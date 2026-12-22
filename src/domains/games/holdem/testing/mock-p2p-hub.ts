import type { P2pTransport, P2pTransportError } from "../net/trystero-transport.ts";

/** Records one directed delivery on the in-memory network. */
export interface MockWirePacket {
  readonly from: string;
  readonly to: string;
  readonly payload: string;
}

interface PeerListeners {
  readonly messages: Set<(payload: string, fromPeerId: string) => void>;
  readonly joins: Set<(peerId: string) => void>;
  readonly leaves: Set<(peerId: string) => void>;
  readonly errors: Set<(error: P2pTransportError) => void>;
}

/** Connects test sessions and controllers in a synchronous in-memory room. */
export class MockP2pHub {
  /** Shared room code exposed by every connection. */
  readonly roomCode: string;
  /** Directed packets in delivery order, including broadcast recipients. */
  readonly packets: MockWirePacket[] = [];
  /** One payload per broadcast, even in an empty room. */
  readonly broadcasts: string[] = [];
  /** Peers that explicitly left the room. */
  readonly departures: string[] = [];

  readonly #peers = new Map<string, PeerListeners>();

  /** Creates a room with the default code PLAY23 or a supplied code. */
  constructor(options: string | { readonly roomCode?: string } = {}) {
    this.roomCode = typeof options === "string" ? options : (options.roomCode ?? "PLAY23");
  }

  /**
   * Announces a new peer and replays other connected peers to its join listeners.
   *
   * @throws `Error` synchronously if the peer ID is already connected.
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

    let announced = false;
    const announce = () => {
      if (announced || isConnected() === false) {
        return;
      }
      announced = true;
      for (const other of this.#peers.values()) {
        if (other !== peer) {
          for (const handler of other.joins) {
            handler(selfPeerId);
          }
        }
      }
    };

    return {
      roomCode: this.roomCode,
      selfPeerId,
      sendTo: async (peerId, payload) => {
        if (isConnected()) {
          this.send(selfPeerId, peerId, payload);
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
        const unsubscribe = subscribe(peer.joins, handler);
        if (isConnected()) {
          for (const peerId of this.#peers.keys()) {
            if (peerId !== selfPeerId) {
              handler(peerId);
            }
          }
          announce();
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

  /** Records a packet and delivers it to the recipient if connected. */
  send(from: string, to: string, payload: string): void {
    this.packets.push({ from, to, payload });
    for (const handler of this.#peers.get(to)?.messages ?? []) {
      handler(payload, from);
    }
  }

  /** Simulates a dropped connection and notifies the remaining peers. */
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

  /** Injects a local error without changing room membership. */
  fail(peerId: string, error: P2pTransportError = { code: "offline", message: "Offline" }): void {
    for (const handler of this.#peers.get(peerId)?.errors ?? []) {
      handler(error);
    }
  }
}
