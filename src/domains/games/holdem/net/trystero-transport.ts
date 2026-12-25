import { MAX_SEATS } from "../constants/holdem.ts";
import type { HoldemEvent, HoldemObserver } from "../types/observability.ts";
import { normalizeRoomCode } from "./normalize-room-code.ts";

/** 시그널링 네트워크에서 이 사이트의 홀덤 방을 식별합니다. */
const DEFAULT_HOLDEM_APP_ID = "imhonglu.github.io/holdem";

/** 로컬 오류 처리기에 전달할 방 오류나 메시지 전송 실패 정보를 담습니다. */
export interface P2pTransportError {
  readonly code: string;
  readonly message: string;
  readonly peerId?: string;
  /** 전송에 실패한 원문으로, 로컬 오류 구독자에게만 전달합니다. */
  readonly payload?: string;
  readonly turnConfigured?: boolean;
  readonly cause?: unknown;
}

/** 같은 방의 피어들과 직렬화한 홀덤 메시지를 주고받습니다. */
export interface P2pTransport {
  readonly roomCode: string;
  readonly selfPeerId: string;
  /** 지정한 피어 한 명에게만 메시지를 보냅니다. */
  readonly sendTo: (peerId: string, payload: string) => Promise<void>;
  /** 다른 모든 피어에게 메시지를 보냅니다. */
  readonly broadcast: (payload: string) => Promise<void>;
  /** 수신 메시지를 구독하고 구독 해제 함수를 반환합니다. */
  readonly onMessage: (handler: (payload: string, fromPeerId: string) => void) => () => void;
  /** 현재 방에 있는 피어를 차례로 알리고 새 피어의 입장을 구독합니다. */
  readonly onPeerJoin: (handler: (peerId: string) => void) => () => void;
  /** 피어의 퇴장을 구독합니다. */
  readonly onPeerLeave: (handler: (peerId: string) => void) => () => void;
  /** 전송 오류를 구독합니다. */
  readonly onError: (handler: (error: P2pTransportError) => void) => () => void;
  /** 연결 종료와 모든 구독 해제를 한 번만 수행합니다. */
  readonly leave: () => Promise<void>;
}

interface Peer {
  readonly peerId: string;
}

interface HoldemChannel {
  readonly send: (payload: string, options?: { target: string }) => Promise<void>;
  readonly onMessage: (handler: (payload: unknown, peer: Peer) => void) => () => void;
}

/** 홀덤에서 사용하는 Trystero 방의 기능만 정의합니다. */
export interface TrysteroRoomLike {
  readonly ready: Promise<void>;
  /** 로컬 피어의 식별 정보를 비동기로 반환합니다. */
  readonly getSelf: () => Promise<Peer>;
  /** 지정한 이름의 메시지 채널을 엽니다. */
  readonly makeAction: (name: string) => HoldemChannel;
  /** 피어의 입장을 구독하며 현재 방에 있는 피어도 알리도록 설정할 수 있습니다. */
  readonly onPeerJoin: (
    handler: (peer: Peer) => void,
    options?: { replay?: boolean },
  ) => () => void;
  /** 피어의 퇴장을 구독합니다. */
  readonly onPeerLeave: (handler: (peer: Peer) => void) => () => void;
  /** 방 오류를 구독합니다. */
  readonly onError: (handler: (error: P2pTransportError) => void) => () => void;
  /** 방 연결을 종료합니다. */
  readonly leave: () => Promise<void>;
}

/** 방 검색과 진단, 방 제공자를 설정합니다. */
export interface TrysteroTransportOptions {
  /** @defaultValue `"imhonglu.github.io/holdem"` */
  readonly appId?: string;
  /** @defaultValue `MAX_SEATS` */
  readonly maxUsers?: number;
  readonly onEvent?: HoldemObserver;
  /** @defaultValue `Date.now` */
  readonly now?: () => number;
  /**
   * 기본 Trystero 제공자를 불러오지 않고 방을 제공합니다.
   *
   * @defaultValue 필요할 때 불러오는 Trystero의 `joinRoom` 함수입니다.
   */
  readonly joinRoom?: (
    config: { readonly appId: string; readonly identity: "none"; readonly maxUsers: number },
    roomId: string,
  ) => TrysteroRoomLike;
}

const internalToken = Symbol("TrysteroTransport");

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** 사용할 준비가 된 Trystero 방과 해당 방의 홀덤 채널을 소유합니다. */
export class TrysteroTransport implements P2pTransport {
  /** 정규화한 초대 코드입니다. */
  readonly roomCode: string;
  /** 이 연결에서 사용하는 로컬 피어 식별자입니다. */
  readonly selfPeerId: string;

  readonly #room: TrysteroRoomLike;
  readonly #channel: HoldemChannel;
  readonly #peers = new Set<string>();
  readonly #joinHandlers = new Set<(peerId: string) => void>();
  readonly #leaveHandlers = new Set<(peerId: string) => void>();
  readonly #messageHandlers = new Set<(payload: string, fromPeerId: string) => void>();
  readonly #errorHandlers = new Set<(error: P2pTransportError) => void>();
  readonly #unsubscribes: (() => void)[] = [];
  readonly #onEvent: HoldemObserver | undefined;
  readonly #now: () => number;
  readonly #pendingSends = new Set<Promise<unknown>>();
  #isConnecting = true;
  #closePromise: Promise<void> | undefined;

  private constructor(
    token: typeof internalToken,
    room: TrysteroRoomLike,
    roomCode: string,
    selfPeerId: string,
    onEvent: HoldemObserver | undefined,
    now: () => number,
  ) {
    if (token !== internalToken) {
      throw new TypeError("Use TrysteroTransport.connect().");
    }

    this.roomCode = roomCode;
    this.selfPeerId = selfPeerId;
    this.#room = room;
    this.#onEvent = onEvent;
    this.#now = now;
    this.#channel = room.makeAction("holdem");
  }

  /**
   * 방 코드를 검증한 뒤 입장하고 로컬 피어와 채널이 준비되면 연결 객체를 반환합니다.
   *
   * @throws `RangeError` - 방 코드가 유효하지 않으면 입장 전에 이 오류로 Promise가 거부됩니다.
   * @throws 연결에 실패하고 정리가 성공하면 원래 연결 오류로 Promise가 거부됩니다.
   * @throws `AggregateError` - 방 준비나 구독 설정에 실패하고 정리도 실패하면 이 오류로 Promise가 거부됩니다.
   * 초기화 오류가 먼저 오고 정리 오류가 발생 순서대로 이어집니다.
   */
  static async connect(
    roomCode: string,
    options: TrysteroTransportOptions = {},
  ): Promise<TrysteroTransport> {
    const code = normalizeRoomCode(roomCode);
    if (code === null) {
      throw new RangeError("Invalid room code.");
    }

    const {
      appId = DEFAULT_HOLDEM_APP_ID,
      maxUsers = MAX_SEATS,
      onEvent,
      now = Date.now,
    } = options;
    let room: TrysteroRoomLike | undefined;
    let transport: TrysteroTransport | undefined;
    try {
      const joinRoom = options.joinRoom ?? (await import("trystero")).joinRoom;
      // 다음 방문까지 플레이어 식별 정보가 남지 않도록 세션별 피어 ID를 사용합니다.
      // https://github.com/dmotz/trystero#joinroom
      room = joinRoom({ appId, identity: "none", maxUsers }, code);
      await room.ready;
      const self = await room.getSelf();
      transport = new TrysteroTransport(internalToken, room, code, self.peerId, onEvent, now);
      transport.#subscribeRoom();
      transport.#isConnecting = false;
      return transport;
    } catch (error) {
      try {
        onEvent?.({
          type: "transport-error",
          scope: "transport",
          roomCode: code,
          timestamp: now(),
          code: "connect-failed",
          message: errorMessage(error),
        });
      } catch {
        // 관찰자에서 오류가 발생해도 방을 정리해야 합니다.
      }
      if (transport) {
        await transport.#close(error);
      } else {
        try {
          await room?.leave();
        } catch (leaveError) {
          throw new AggregateError([error, leaveError], "Failed to initialize Trystero transport.");
        }
      }
      throw error;
    }
  }

  /** 지정한 피어에게만 데이터를 보내고 실패하면 오류와 함께 대상 피어 ID를 보고합니다. */
  readonly sendTo = (peerId: string, payload: string): Promise<void> => this.#send(payload, peerId);

  /** 다른 모든 피어에게 데이터를 보냅니다. */
  readonly broadcast = (payload: string): Promise<void> => this.#send(payload);

  /** 수신한 문자열과 발신 피어 정보를 구독합니다. */
  readonly onMessage: P2pTransport["onMessage"] = (handler) =>
    this.#subscribe(this.#messageHandlers, handler);

  /**
   * 이미 연결된 피어를 차례로 알리되 진단 이벤트는 다시 발생시키지 않습니다.
   *
   * @throws 기존 피어를 알리다가 콜백이 동기 예외를 던지면 이번 구독만 해제하고 원래 예외를 다시 던집니다.
   */
  readonly onPeerJoin: P2pTransport["onPeerJoin"] = (handler) => {
    const unsubscribe = this.#subscribe(this.#joinHandlers, handler);
    try {
      for (const peerId of this.#peers) {
        handler(peerId);
      }
    } catch (error) {
      unsubscribe();
      throw error;
    }
    return unsubscribe;
  };

  /** 피어의 퇴장을 구독합니다. */
  readonly onPeerLeave: P2pTransport["onPeerLeave"] = (handler) =>
    this.#subscribe(this.#leaveHandlers, handler);

  /** 방 오류와 메시지 전송 오류의 세부 정보를 모두 구독합니다. */
  readonly onError: P2pTransport["onError"] = (handler) =>
    this.#subscribe(this.#errorHandlers, handler);

  /**
   * 새 전송을 차단하고 진행 중인 전송이 모두 끝나면 방을 떠납니다.
   *
   * @returns 모든 호출자가 공유하는 종료 작업의 Promise입니다.
   *
   * @throws 정리 단계 중 하나만 실패하면 원래 오류로 Promise가 거부됩니다.
   * @throws `AggregateError` - 여러 단계가 실패하면 모든 오류를 발생 순서대로 담은 이 오류로 Promise가 거부됩니다.
   */
  readonly leave = (): Promise<void> => this.#close();

  /** 설정 도중에 실패해도 일반 종료 절차로 정리할 수 있도록 구독할 때마다 해제 함수를 즉시 등록합니다. */
  #subscribeRoom() {
    this.#unsubscribes.push(this.#room.onError((error) => this.#reportError(error)));
    this.#unsubscribes.push(
      this.#channel.onMessage((payload, { peerId }) => {
        if (typeof payload === "string") {
          for (const handler of this.#messageHandlers) {
            handler(payload, peerId);
          }
        }
      }),
    );
    this.#unsubscribes.push(
      this.#room.onPeerJoin(({ peerId }) => this.#peerJoined(peerId), { replay: true }),
    );
    this.#unsubscribes.push(this.#room.onPeerLeave(({ peerId }) => this.#peerLeft(peerId)));
    this.#onEvent?.({
      type: "transport-connected",
      scope: "transport",
      roomCode: this.roomCode,
      selfPeerId: this.selfPeerId,
      timestamp: this.#now(),
    });
  }

  /** 같은 콜백을 여러 번 등록해도 각 구독을 독립적으로 해제합니다. */
  #subscribe<Args extends unknown[]>(
    handlers: Set<(...args: Args) => void>,
    handler: (...args: Args) => void,
  ) {
    const entry = (...args: Args) => handler(...args);
    if (this.#closePromise === undefined) {
      handlers.add(entry);
    }
    return () => {
      handlers.delete(entry);
    };
  }

  /** 방을 떠나기 전까지 기다릴 전송을 기록하고 종료 중에는 실패를 보고하지 않습니다. */
  async #send(payload: string, peerId?: string) {
    if (this.#closePromise) {
      return;
    }

    let sending: Promise<void> | undefined;
    try {
      sending =
        peerId === undefined
          ? this.#channel.send(payload)
          : this.#channel.send(payload, { target: peerId });
      this.#pendingSends.add(sending);
      await sending;
    } catch (error) {
      this.#reportError({
        code: "send-failed",
        message: errorMessage(error),
        payload,
        ...(peerId === undefined ? {} : { peerId }),
        cause: error,
      });
    } finally {
      if (sending) {
        this.#pendingSends.delete(sending);
      }
    }
  }

  /** 연결에 성공한 뒤에는 진단 관찰자의 예외가 피어 상태나 전송 오류의 전파를 막지 않게 합니다. */
  #emitEvent(createEvent: () => HoldemEvent) {
    try {
      this.#onEvent?.(createEvent());
    } catch (error) {
      if (this.#isConnecting) {
        throw error;
      }
    }
  }

  #peerJoined(peerId: string) {
    if (this.#peers.has(peerId)) {
      return;
    }
    this.#peers.add(peerId);
    this.#emitEvent(() => ({
      type: "peer-joined",
      scope: "transport",
      timestamp: this.#now(),
      roomCode: this.roomCode,
      peerId,
    }));
    for (const handler of this.#joinHandlers) {
      handler(peerId);
    }
  }

  #peerLeft(peerId: string) {
    if (this.#peers.delete(peerId) === false) {
      return;
    }
    this.#emitEvent(() => ({
      type: "peer-left",
      scope: "transport",
      timestamp: this.#now(),
      roomCode: this.roomCode,
      peerId,
    }));
    for (const handler of this.#leaveHandlers) {
      handler(peerId);
    }
  }

  /** 전송 원문과 오류 원인, 릴레이 세부 정보는 로컬 오류 구독자에게만 전달합니다. */
  #reportError(error: P2pTransportError) {
    if (this.#closePromise) {
      return;
    }
    const { code, message, peerId } = error;
    this.#emitEvent(() => ({
      type: "transport-error",
      scope: "transport",
      timestamp: this.#now(),
      roomCode: this.roomCode,
      code,
      message,
      ...(peerId === undefined ? {} : { peerId }),
    }));
    for (const handler of this.#errorHandlers) {
      handler(error);
    }
  }

  /** 설정 오류를 연결 종료 중 발생한 오류보다 먼저 기록합니다. */
  #close(...errors: unknown[]) {
    if (this.#closePromise) {
      return this.#closePromise;
    }

    this.#closePromise = Promise.resolve().then(() => this.#finishClose(errors));
    this.#peers.clear();
    this.#joinHandlers.clear();
    this.#leaveHandlers.clear();
    this.#messageHandlers.clear();
    this.#errorHandlers.clear();
    for (const unsubscribe of this.#unsubscribes.reverse()) {
      try {
        unsubscribe();
      } catch (error) {
        errors.push(error);
      }
    }
    this.#unsubscribes.length = 0;
    return this.#closePromise;
  }

  /** 전송 중 동기적으로 종료가 요청되면 해당 전송의 Promise가 등록된 뒤에 기다립니다. */
  async #finishClose(errors: unknown[]) {
    await Promise.allSettled(this.#pendingSends);

    try {
      await this.#room.leave();
    } catch (error) {
      errors.push(error);
    }

    try {
      this.#onEvent?.({
        type: "session-closed",
        scope: "transport",
        timestamp: this.#now(),
        roomCode: this.roomCode,
      });
    } catch (error) {
      errors.push(error);
    }

    if (errors.length === 1) {
      throw errors[0];
    }
    if (errors.length > 1) {
      throw new AggregateError(errors, "Failed to close Trystero transport.");
    }
  }
}
