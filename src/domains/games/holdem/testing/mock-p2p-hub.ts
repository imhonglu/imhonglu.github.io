import type { P2pTransport, P2pTransportError } from "../net/trystero-transport.ts";

/** 메모리 내 네트워크에서 특정 수신자에게 보낸 패킷 한 건을 기록합니다. */
export interface MockWirePacket {
  readonly from: string;
  readonly to: string;
  readonly payload: string;
}

interface PeerListeners {
  readonly messages: Set<(payload: string, fromPeerId: string) => void>;
  readonly joins: Set<{ readonly handler: (peerId: string) => void }>;
  readonly leaves: Set<(peerId: string) => void>;
  readonly errors: Set<(error: P2pTransportError) => void>;
}

/** 메모리에서 동기적으로 동작하는 방에 테스트용 세션과 컨트롤러를 연결합니다. */
export class MockP2pHub {
  /** 모든 연결에서 같은 방 코드를 제공합니다. */
  readonly roomCode: string;
  /** 대기 중인 패킷과 브로드캐스트 수신자별 패킷을 포함해 전송 순서대로 기록합니다. */
  readonly packets: MockWirePacket[] = [];
  /** 방이 비어 있어도 브로드캐스트마다 페이로드를 하나씩 기록합니다. */
  readonly broadcasts: string[] = [];
  /** 명시적으로 퇴장한 피어를 기록합니다. */
  readonly departures: string[] = [];

  readonly #peers = new Map<string, PeerListeners>();
  readonly #pendingDeliveries: (() => void)[] = [];
  #isDeliveryPaused = false;

  /** 지정한 코드로 방을 생성합니다. 코드를 생략하면 `PLAY23`을 사용합니다. */
  constructor(options: string | { readonly roomCode?: string } = {}) {
    this.roomCode = typeof options === "string" ? options : (options.roomCode ?? "PLAY23");
  }

  /**
   * 기존 피어에 새 피어의 입장을 알리고 새 피어의 입장 리스너에 이미 연결된 다른 피어들을 알려 줍니다.
   *
   * @throws `Error` 같은 ID의 피어가 이미 연결되어 있으면 동기적으로 던집니다.
   */
  connect(selfPeerId: string): P2pTransport {
    if (this.#peers.has(selfPeerId)) {
      throw new Error("Peer already connected.");
    }

    const peer: PeerListeners = {
      messages: new Set(),
      joins: new Set(),
      leaves: new Set(),
      errors: new Set(),
    };
    this.#peers.set(selfPeerId, peer);
    const isConnected = () => this.#peers.get(selfPeerId) === peer;

    function subscribe<T>(listeners: Set<T>, handler: T) {
      if (isConnected()) {
        listeners.add(handler);
      }
      return () => {
        listeners.delete(handler);
      };
    }

    let hasAnnounced = false;
    const announce = () => {
      if (hasAnnounced || isConnected() === false) {
        return;
      }
      hasAnnounced = true;
      for (const other of this.#peers.values()) {
        if (other !== peer) {
          for (const { handler } of other.joins) {
            handler(selfPeerId);
          }
        }
      }
    };

    return {
      roomCode: this.roomCode,
      selfPeerId,
      sendTo: async (peerId, payload) => {
        if (isConnected() === false) {
          return;
        }
        try {
          this.send(selfPeerId, peerId, payload);
        } catch (cause) {
          this.fail(selfPeerId, {
            code: "send-failed",
            message: cause instanceof Error ? cause.message : String(cause),
            peerId,
            payload,
            cause,
          });
        }
      },
      broadcast: async (payload) => {
        if (isConnected() === false) {
          return;
        }
        this.broadcasts.push(payload);
        for (const peerId of this.#peers.keys()) {
          if (peerId !== selfPeerId) {
            this.send(selfPeerId, peerId, payload);
          }
        }
      },
      onMessage: (handler) => subscribe(peer.messages, handler),
      onPeerJoin: (handler) => {
        const unsubscribe = subscribe(peer.joins, { handler });
        if (!isConnected()) {
          return unsubscribe;
        }

        try {
          for (const peerId of this.#peers.keys()) {
            if (peerId !== selfPeerId) {
              handler(peerId);
            }
          }
          announce();
        } catch (error) {
          unsubscribe();
          throw error;
        }

        return unsubscribe;
      },
      onPeerLeave: (handler) => subscribe(peer.leaves, handler),
      onError: (handler) => subscribe(peer.errors, handler),
      leave: async () => {
        if (isConnected()) {
          this.departures.push(selfPeerId);
          this.disconnect(selfPeerId);
        }
      },
    };
  }

  /** 메시지는 대기열에 넣고 피어의 입장과 퇴장은 계속 동기적으로 알립니다. */
  pauseDelivery(): void {
    this.#isDeliveryPaused = true;
  }

  /** 일시 중지 설정을 유지한 채 대기 중인 메시지와 동기 응답을 전송 순서대로 모두 전달합니다. */
  flushDelivery(): void {
    while (this.#pendingDeliveries.length > 0) {
      this.#pendingDeliveries.shift()?.();
    }
  }

  /** 대기 중인 메시지를 모두 전달한 뒤 즉시 전달을 재개합니다. */
  resumeDelivery(): void {
    this.flushDelivery();
    this.#isDeliveryPaused = false;
  }

  /** 패킷을 즉시 기록하고 전송 시점의 연결로만 전달합니다. */
  send(from: string, to: string, payload: string): void {
    this.packets.push({ from, to, payload });
    const peer = this.#peers.get(to);
    if (peer === undefined) {
      return;
    }

    const deliver = () => {
      for (const handler of peer.messages) {
        handler(payload, from);
      }
    };
    if (this.#isDeliveryPaused) {
      this.#pendingDeliveries.push(deliver);
    } else {
      deliver();
    }
  }

  /** 연결이 끊긴 상황을 재현하고 남은 피어에 알립니다. */
  disconnect(peerId: string): void {
    const peer = this.#peers.get(peerId);
    if (peer === undefined) {
      return;
    }

    this.#peers.delete(peerId);
    peer.messages.clear();
    peer.joins.clear();
    peer.leaves.clear();
    peer.errors.clear();
    for (const other of this.#peers.values()) {
      for (const handler of other.leaves) {
        handler(peerId);
      }
    }
  }

  /** 방에 참여 중인 피어를 변경하지 않고 로컬 오류를 주입합니다. */
  fail(
    peerId: string,
    error: P2pTransportError & { readonly payload?: string } = {
      code: "offline",
      message: "Offline",
    },
  ): void {
    for (const handler of this.#peers.get(peerId)?.errors ?? []) {
      handler(error);
    }
  }
}
