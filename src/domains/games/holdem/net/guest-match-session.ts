import type { LegalActions, PlayerAction, SeatTableView } from "../types/game.ts";
import type { HoldemEvent, HoldemObserver } from "../types/observability.ts";
import type { ClientToHostMessage, LobbySnapshot, P2pNoticeCode } from "../types/p2p-protocol.ts";
import type { P2pTableStatus } from "../types/p2p-table-status.ts";
import type { P2pTransport, P2pTransportError } from "../types/p2p-transport.ts";
import { disposeAll } from "./dispose-all.ts";
import { parseClientToHostMessage } from "./parse-client-to-host-message.ts";
import { parseHostToClientMessage } from "./parse-host-to-client-message.ts";
import { readAction } from "./read-action.ts";
import { readObject, readOwn } from "./read-object.ts";
import { sanitizeDisplayName } from "./sanitize-display-name.ts";
import { serializeP2pMessage } from "./serialize-p2p-message.ts";

/** 입장, 액션 또는 연결 종료에 관한 최신 알림을 나타냅니다. */
interface P2pNotice {
  /** 게스트에게 알린 상황을 식별합니다. */
  readonly code: P2pNoticeCode;
  /** 게스트가 이해할 수 있도록 알림 사유를 설명합니다. */
  readonly message: string;
}

/** 호스트 탐색, 입장 승인 여부, 호스트와의 연결 끊김을 추적합니다. */
type GuestConnectionState = "connecting" | "connected" | "host-disconnected" | "rejected";

/** 게스트의 방 참여 상태, 좌석에서 보이는 테이블 정보, 최근 로컬 전송 오류를 담습니다. */
export interface GuestSessionSnapshot {
  /** 현재 연결된 방의 초대 코드입니다. */
  readonly roomCode: string;
  /** 누구 차례인지 판단할 때 쓰는 로컬 피어 ID입니다. */
  readonly selfPeerId: string;
  /** 현재 입장 승인 여부와 연결 상태를 나타냅니다. */
  readonly connectionState: GuestConnectionState;
  /** 유효한 로비 정보를 처음 보낸 피어를 호스트로 고정하고 연결이 끊겨도 ID를 유지합니다. */
  readonly hostPeerId: string | null;
  /** 호스트가 보낸 최신 참가자 목록과 경기 상태입니다. */
  readonly lobby: LobbySnapshot | null;
  /** 게스트에게 보이는 테이블 정보로, 로비가 대기 상태로 돌아가면 지웁니다. */
  readonly view: SeatTableView | null;
  /** 현재 테이블에서 게스트가 선택할 수 있도록 호스트가 제시한 액션입니다. */
  readonly legalActions: LegalActions | null;
  /** 호스트가 테이블 정보와 함께 보낸 상태 메시지입니다. */
  readonly statusMessage: string | null;
  /** 호스트가 보낸 구조화된 테이블 상태입니다. 구버전 호스트에서는 `null`입니다. */
  readonly tableStatus: P2pTableStatus | null;
  /** 가장 최근에 받은 알림으로, 다음에 테이블을 갱신할 때 지웁니다. */
  readonly notice: P2pNotice | null;
  /** 로컬 오류의 상세 정보로, 원인을 알 수 있으면 원래 오류도 포함합니다. */
  readonly error: P2pTransportError | null;
}

/** 게스트의 연결, 식별 정보, 관찰자를 지정합니다. */
export interface GuestSessionOptions {
  /** 세션 생성이 끝나면 세션이 이 연결의 소유권을 넘겨받습니다. */
  readonly transport: P2pTransport;
  /** 이름이 비어 있거나 공백뿐이면 `Guest`를 사용합니다. */
  readonly playerName: string;
  /** 초기 스냅샷과 이후 변경 사항을 받습니다. */
  readonly onUpdate: (snapshot: GuestSessionSnapshot) => void;
  /** 비공개 테이블 정보를 제외한 공개 진단 정보를 받습니다. */
  readonly onEvent?: HoldemObserver;
  /**
   * 이벤트 발생 시각을 밀리초 단위로 반환합니다.
   *
   * @defaultValue `Date.now`
   */
  readonly now?: () => number;
}

/** 전송 원문이 없는 대역과 현재 차례의 액션 전송 실패에만 재시도를 허용합니다. */
function canRetryAction(error: P2pTransportError, actionSeq: number) {
  const payload = readOwn(readObject(error), "payload");
  if (payload === undefined) {
    return true;
  }

  const failed = typeof payload === "string" ? parseClientToHostMessage(payload) : null;
  return failed?.type === "action" && failed.actionSeq === actionSeq;
}

/** 자신을 호스트로 명시한 로비 정보를 처음 보낸 피어를 호스트로 고정하고 게스트 좌석 하나를 관리합니다. */
export class GuestMatchSession {
  readonly #transport: P2pTransport;
  readonly #playerName: string;
  readonly #onUpdate: GuestSessionOptions["onUpdate"];
  readonly #onEvent: HoldemObserver | undefined;
  readonly #now: () => number;
  readonly #greetedPeers = new Set<string>();
  readonly #unsubscribes: (() => void)[] = [];
  readonly #pendingSends = new Set<Promise<unknown>>();
  #snapshot: GuestSessionSnapshot;
  #lastAcceptedSeq: number | null = null;
  #currentActionSeq: number | null = null;
  #pendingActionSeq: number | null = null;
  #closePromise: Promise<void> | undefined;

  /**
   * 연결 중임을 알리고 기존 피어와 새로 참여하는 피어 중에서 호스트를 찾기 시작합니다.
   *
   * @throws 구독 설정과 롤백이 모두 실패하면 `AggregateError`를 동기적으로 던집니다.
   */
  constructor(options: GuestSessionOptions) {
    const { transport } = options;
    this.#transport = transport;
    this.#playerName = sanitizeDisplayName(options.playerName, "Guest");
    this.#onUpdate = options.onUpdate;
    this.#onEvent = options.onEvent;
    this.#now = options.now ?? Date.now;
    this.#snapshot = {
      roomCode: transport.roomCode,
      selfPeerId: transport.selfPeerId,
      connectionState: "connecting",
      hostPeerId: null,
      lobby: null,
      view: null,
      legalActions: null,
      statusMessage: null,
      tableStatus: null,
      notice: null,
      error: null,
    };
    this.#onUpdate(this.#snapshot);

    try {
      this.#unsubscribes.push(
        transport.onError((error) => {
          if (
            this.#pendingActionSeq !== null &&
            error.code === "send-failed" &&
            error.peerId === this.#snapshot.hostPeerId &&
            canRetryAction(error, this.#pendingActionSeq)
          ) {
            this.#pendingActionSeq = null;
          }
          this.#reportError(error);
        }),
      );
      this.#unsubscribes.push(
        transport.onMessage((payload, peerId) => this.#receive(payload, peerId)),
      );
      this.#unsubscribes.push(
        transport.onPeerLeave((peerId) => {
          if (peerId === this.#snapshot.hostPeerId) {
            this.#disconnect(peerId, "Host disconnected.");
          }
        }),
      );
      // 기존 피어의 참여 이벤트를 재생하면 `hello`에 대한 응답이 동기적으로 도착할 수 있습니다.
      this.#unsubscribes.push(
        transport.onPeerJoin((peerId) => {
          const { connectionState, hostPeerId } = this.#snapshot;
          if (connectionState === "connecting" && hostPeerId === null) {
            this.#greet(peerId);
          }
        }),
      );
    } catch (error) {
      this.#closePromise = Promise.resolve();
      const errors = disposeAll(this.#unsubscribes, [error]);
      this.#unsubscribes.length = 0;
      if (errors.length > 1) {
        throw new AggregateError(errors, "Failed to initialize guest match session.");
      }
      throw error;
    }
  }

  /** 게스트에게 전달한 최신 스냅샷을 반환합니다. */
  getSnapshot(): GuestSessionSnapshot {
    return this.#snapshot;
  }

  /** 형식이 올바른 액션만 전송하고 같은 순번에서 응답을 기다리는 액션을 하나로 제한합니다. */
  submitAction(action: PlayerAction): boolean {
    const { connectionState, hostPeerId, selfPeerId, view } = this.#snapshot;
    if (
      this.#closePromise !== undefined ||
      this.#currentActionSeq === null ||
      this.#pendingActionSeq === this.#currentActionSeq ||
      connectionState !== "connected" ||
      hostPeerId === null ||
      view === null ||
      view.result !== null ||
      view.actingSeatId !== selfPeerId
    ) {
      return false;
    }

    let validated: PlayerAction;
    try {
      validated = readAction(action);
    } catch {
      return false;
    }

    const { handNumber } = view;
    // `sendTo`가 반환되기 전에 동기 응답이 도착해 다음 차례가 열릴 수 있습니다.
    this.#pendingActionSeq = this.#currentActionSeq;
    void this.#send(hostPeerId, {
      type: "action",
      handNumber,
      actionSeq: this.#currentActionSeq,
      action: validated,
    });
    this.#emit({
      ...this.#context(),
      type: "action-submitted",
      handNumber,
      seatId: selfPeerId,
      actionType: validated.type,
    });
    return true;
  }

  /**
   * 업데이트 수신과 새 전송을 중단하고 진행 중인 전송이 모두 끝나면 연결을 종료합니다.
   *
   * @returns 모든 호출자가 공유하는 종료 작업의 Promise입니다.
   *
   * @throws 정리 단계 하나만 실패하면 원래 오류로 Promise를 거부합니다.
   * @throws 여러 단계가 실패하면 모든 오류를 발생 순서대로 담은 `AggregateError`로 Promise를 거부합니다.
   */
  close(): Promise<void> {
    if (this.#closePromise) {
      return this.#closePromise;
    }

    const errors: unknown[] = [];
    this.#closePromise = Promise.resolve().then(() => this.#finishClose(errors));
    this.#currentActionSeq = null;
    this.#pendingActionSeq = null;
    disposeAll(this.#unsubscribes, errors);
    this.#unsubscribes.length = 0;
    return this.#closePromise;
  }

  #context(): { scope: "guest"; roomCode: string; timestamp: number } {
    return { scope: "guest", roomCode: this.#snapshot.roomCode, timestamp: this.#now() };
  }

  /** 진단 관찰자의 예외가 메시지 처리나 전송 실패 보고를 중단하지 않도록 합니다. */
  #emit(event: HoldemEvent) {
    try {
      this.#onEvent?.(event);
    } catch {
      // 종료 이벤트의 예외만 정리 오류로 모아 호출자에게 전달합니다.
    }
  }

  #update(changes: Partial<GuestSessionSnapshot>) {
    this.#snapshot = { ...this.#snapshot, ...changes };
    this.#onUpdate(this.#snapshot);
  }

  /** 로비 응답이 동기적으로 와도 인사를 반복하지 않도록 전송 전에 피어를 기록합니다. */
  #greet(peerId: string) {
    if (this.#greetedPeers.has(peerId) || this.#closePromise !== undefined) {
      return;
    }

    this.#greetedPeers.add(peerId);
    void this.#send(peerId, { type: "hello", name: this.#playerName });
  }

  /** 이전 전송의 실패를 뒤늦게 알아도 새 차례의 대기 상태는 해제하지 않습니다. */
  async #send(peerId: string, message: ClientToHostMessage) {
    if (this.#closePromise) {
      return;
    }

    let sending: Promise<void> | undefined;
    try {
      sending = this.#transport.sendTo(peerId, serializeP2pMessage(message));
      this.#pendingSends.add(sending);
      await sending;
    } catch (cause) {
      if (this.#closePromise) {
        return;
      }
      if (message.type === "action" && this.#pendingActionSeq === message.actionSeq) {
        this.#pendingActionSeq = null;
      }
      this.#reportError({
        code: "send-failed",
        peerId,
        message: cause instanceof Error ? cause.message : String(cause),
        cause,
      });
    } finally {
      if (sending) {
        this.#pendingSends.delete(sending);
      }
    }
  }

  #drop(peerId: string, reason: string) {
    this.#emit({ ...this.#context(), type: "message-dropped", peerId, reason });
  }

  /** 정상적인 게스트 메시지를 형식이 잘못된 패킷이나 호스트를 사칭한 갱신 메시지와 구분합니다. */
  #receive(payload: string, peerId: string) {
    const message = parseHostToClientMessage(payload);
    if (message === null) {
      if (parseClientToHostMessage(payload) === null) {
        this.#drop(peerId, "Malformed host message.");
      }
      return;
    }

    const { hostPeerId, roomCode, selfPeerId } = this.#snapshot;
    if (hostPeerId !== null && peerId !== hostPeerId) {
      this.#drop(peerId, "Ignored host message from non-host peer.");
      return;
    }

    switch (message.type) {
      case "lobby": {
        const { lobby } = message;
        if (lobby.roomCode !== roomCode) {
          this.#drop(peerId, "Mismatched roomCode in lobby.");
          return;
        }
        if (lobby.hostPeerId !== peerId) {
          this.#drop(peerId, "Mismatched hostPeerId in lobby.");
          return;
        }
        this.#acceptLobby(lobby);
        return;
      }
      case "table-state": {
        if (hostPeerId === null) {
          this.#drop(peerId, "Received table state before host discovery.");
          return;
        }
        const { actionSeq, view, legalActions, statusMessage } = message;
        if (view.viewerSeatId !== null && view.viewerSeatId !== selfPeerId) {
          this.#drop(peerId, "Mismatched viewerSeatId in table state.");
          return;
        }
        if (actionSeq !== this.#currentActionSeq) {
          // 로비로 돌아간 뒤에는 직전 차례의 재전송도 이전 경기의 상태입니다.
          if (this.#lastAcceptedSeq !== null && actionSeq <= this.#lastAcceptedSeq) {
            return;
          }
          this.#lastAcceptedSeq = actionSeq;
          this.#currentActionSeq = actionSeq;
          this.#pendingActionSeq = null;
        }
        this.#update({
          view,
          legalActions,
          statusMessage,
          tableStatus: message.tableStatus ?? null,
          notice: null,
        });
        return;
      }
      case "notice":
        this.#receiveNotice(peerId, message.code, message.message);
    }
  }

  /** 인사를 보내기 전에 호스트를 고정하고 로비로 돌아오면 이전 핸드 정보를 지웁니다. */
  #acceptLobby(lobby: LobbySnapshot) {
    const { connectionState, hostPeerId } = this.#snapshot;
    if (connectionState === "rejected" || connectionState === "host-disconnected") {
      return;
    }

    if (lobby.status === "waiting") {
      this.#currentActionSeq = null;
      this.#pendingActionSeq = null;
    }
    this.#update({
      lobby,
      hostPeerId: lobby.hostPeerId,
      connectionState: "connected",
      ...(lobby.status === "waiting"
        ? { view: null, legalActions: null, statusMessage: null, tableStatus: null }
        : {}),
    });
    if (hostPeerId === null) {
      this.#emit({
        ...this.#context(),
        type: "host-discovered",
        hostPeerId: lobby.hostPeerId,
      });
      this.#greet(lobby.hostPeerId);
    }
  }

  /** 호스트 알림을 입장, 연결, 차례에 따라 구분해 진단 정보를 전달합니다. */
  #receiveNotice(peerId: string, code: P2pNoticeCode, message: string) {
    const notice = { code, message };
    switch (code) {
      case "room-full":
      case "match-in-progress":
        this.#update({ connectionState: "rejected", notice });
        this.#emit({
          ...this.#context(),
          type: "peer-rejected",
          peerId,
          code,
          reason: message,
        });
        return;
      case "host-closed":
        this.#disconnect(this.#snapshot.hostPeerId ?? peerId, message);
        return;
      case "not-your-turn":
      case "illegal-action": {
        const { view, selfPeerId } = this.#snapshot;
        this.#pendingActionSeq = null;
        this.#update({ notice });
        this.#emit({
          ...this.#context(),
          type: "action-rejected",
          handNumber: view?.handNumber ?? 0,
          seatId: selfPeerId,
          code,
          reason: message,
        });
      }
    }
  }

  /** 현재 차례와 액션 응답 대기 상태를 초기화한 뒤 호스트와의 연결이 끊긴 이유를 알립니다. */
  #disconnect(hostPeerId: string, reason: string) {
    this.#currentActionSeq = null;
    this.#pendingActionSeq = null;
    this.#update({
      connectionState: "host-disconnected",
      notice: { code: "host-closed", message: reason },
    });
    this.#emit({ ...this.#context(), type: "host-disconnected", hostPeerId, reason });
  }

  /** 오류 원인과 릴레이 설정은 게스트 쪽에만 보관합니다. */
  #reportError(error: P2pTransportError) {
    if (this.#closePromise) {
      return;
    }
    const { code, message, peerId } = error;
    this.#update({ error });
    this.#emit({
      ...this.#context(),
      type: "transport-error",
      code,
      message,
      ...(peerId === undefined ? {} : { peerId }),
    });
  }

  /** 인사와 액션 전송이 모두 끝난 뒤 연결을 정리합니다. */
  async #finishClose(errors: unknown[]) {
    await Promise.allSettled(this.#pendingSends);

    try {
      await this.#transport.leave();
    } catch (error) {
      errors.push(error);
    }

    try {
      this.#onEvent?.({ ...this.#context(), type: "session-closed" });
    } catch (error) {
      errors.push(error);
    }

    if (errors.length === 1) {
      throw errors[0];
    }
    if (errors.length > 1) {
      throw new AggregateError(errors, "Failed to close guest match session.");
    }
  }
}
