import { MAX_SEATS } from "../constants/holdem.ts";
import type { HoldemObserver } from "../types/observability.ts";
import { normalizeRoomCode } from "./normalize-room-code.ts";

/** Identifies this site's Hold'em rooms on the signaling network. */
const DEFAULT_HOLDEM_APP_ID = "imhonglu.github.io/holdem";

/** Describes a room or delivery failure for local error handlers. */
export interface P2pTransportError {
  readonly code: string;
  readonly message: string;
  readonly peerId?: string;
  readonly turnConfigured?: boolean;
  readonly cause?: unknown;
}

/** Exchanges serialized Hold'em messages with peers in one room. */
export interface P2pTransport {
  readonly roomCode: string;
  readonly selfPeerId: string;
  /** Sends a private message to one peer. */
  readonly sendTo: (peerId: string, payload: string) => Promise<void>;
  /** Sends a message to all other peers. */
  readonly broadcast: (payload: string) => Promise<void>;
  /** Subscribes to incoming messages and returns an unsubscribe function. */
  readonly onMessage: (handler: (payload: string, fromPeerId: string) => void) => () => void;
  /** Replays current peers and subscribes to new arrivals. */
  readonly onPeerJoin: (handler: (peerId: string) => void) => () => void;
  /** Subscribes to departures. */
  readonly onPeerLeave: (handler: (peerId: string) => void) => () => void;
  /** Subscribes to transport failures. */
  readonly onError: (handler: (error: P2pTransportError) => void) => () => void;
  /** Ends the connection and releases all subscriptions once. */
  readonly leave: () => Promise<void>;
}

interface Peer {
  readonly peerId: string;
}

interface HoldemChannel {
  readonly send: (payload: string, options?: { target: string }) => Promise<void>;
  readonly onMessage: (handler: (payload: unknown, peer: Peer) => void) => () => void;
}

/** The subset of a Trystero room used by Hold'em. */
export interface TrysteroRoomLike {
  readonly ready: Promise<void>;
  /** Resolves the local peer identity. */
  readonly getSelf: () => Promise<Peer>;
  /** Opens the named message channel. */
  readonly makeAction: (name: string) => HoldemChannel;
  /** Subscribes to arrivals with optional replay. */
  readonly onPeerJoin: (
    handler: (peer: Peer) => void,
    options?: { replay?: boolean },
  ) => () => void;
  /** Subscribes to peer departures. */
  readonly onPeerLeave: (handler: (peer: Peer) => void) => () => void;
  /** Subscribes to room errors. */
  readonly onError: (handler: (error: P2pTransportError) => void) => () => void;
  /** Closes the room connection. */
  readonly leave: () => Promise<void>;
}

/** Configures room discovery, diagnostics and the room provider. */
export interface TrysteroTransportOptions {
  /** @defaultValue `"imhonglu.github.io/holdem"` */
  readonly appId?: string;
  /** @defaultValue `MAX_SEATS` */
  readonly maxUsers?: number;
  readonly onEvent?: HoldemObserver;
  /** @defaultValue `Date.now` */
  readonly now?: () => number;
  /**
   * Supplies a room without loading the default Trystero provider.
   *
   * @defaultValue Trystero's lazily imported `joinRoom` function.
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

/** Owns a ready Trystero room and its Hold'em channel. */
export class TrysteroTransport implements P2pTransport {
  /** Canonical invitation code. */
  readonly roomCode: string;
  /** Local peer identifier for this connection. */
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
  #leaving: Promise<void> | undefined;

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
   * Joins a validated room and resolves once the local peer and channel are ready.
   *
   * @throws `RangeError` - The promise rejects before joining if the room code is invalid.
   * @throws The promise rejects with the original connection error after rollback.
   * @throws `AggregateError` - If subscription setup and cleanup both fail, the promise
   * rejects with the setup error first, followed by cleanup errors in order.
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
      // Use session peer IDs so a game never persists a player identity across visits.
      // https://github.com/dmotz/trystero#joinroom
      room = joinRoom({ appId, identity: "none", maxUsers }, code);
      await room.ready;
      const self = await room.getSelf();
      transport = new TrysteroTransport(internalToken, room, code, self.peerId, onEvent, now);
      transport.#subscribeRoom();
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
        // A failing observer must not prevent room cleanup.
      }
      if (transport) {
        await transport.#close(error);
      } else {
        try {
          await room?.leave();
        } catch {
          // Preserve the original connection failure before the transport takes ownership.
        }
      }
      throw error;
    }
  }

  /** Sends a private payload and reports failures with the target peer. */
  readonly sendTo = (peerId: string, payload: string): Promise<void> => this.#send(payload, peerId);

  /** Sends a payload to all other peers. */
  readonly broadcast = (payload: string): Promise<void> => this.#send(payload);

  /** Subscribes to string payloads and their senders. */
  readonly onMessage: P2pTransport["onMessage"] = (handler) =>
    this.#subscribe(this.#messageHandlers, handler);

  /** Replays known peers without repeating diagnostic events. */
  readonly onPeerJoin: P2pTransport["onPeerJoin"] = (handler) => {
    const unsubscribe = this.#subscribe(this.#joinHandlers, handler);
    for (const peerId of this.#peers) {
      handler(peerId);
    }
    return unsubscribe;
  };

  /** Subscribes to peer departures. */
  readonly onPeerLeave: P2pTransport["onPeerLeave"] = (handler) =>
    this.#subscribe(this.#leaveHandlers, handler);

  /** Subscribes to full room and delivery errors. */
  readonly onError: P2pTransport["onError"] = (handler) =>
    this.#subscribe(this.#errorHandlers, handler);

  /**
   * Shares one close operation across all callers.
   *
   * @throws The promise rejects with the original error if one cleanup step fails.
   * @throws `AggregateError` - If several steps fail, the promise rejects with all errors in order.
   */
  readonly leave = (): Promise<void> => {
    this.#leaving ??= this.#close();
    return this.#leaving;
  };

  /** Registers each subscription immediately so a partial setup can use the normal shutdown. */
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

  #subscribe<T>(handlers: Set<T>, handler: T) {
    if (this.#leaving === undefined) {
      handlers.add(handler);
    }
    return () => {
      handlers.delete(handler);
    };
  }

  async #send(payload: string, peerId?: string) {
    if (this.#leaving) {
      return;
    }

    try {
      if (peerId === undefined) {
        await this.#channel.send(payload);
      } else {
        await this.#channel.send(payload, { target: peerId });
      }
    } catch (error) {
      this.#reportError({
        code: "send-failed",
        message: errorMessage(error),
        ...(peerId === undefined ? {} : { peerId }),
        cause: error,
      });
    }
  }

  #peerJoined(peerId: string) {
    if (this.#peers.has(peerId)) {
      return;
    }
    this.#peers.add(peerId);
    this.#onEvent?.({
      type: "peer-joined",
      scope: "transport",
      timestamp: this.#now(),
      roomCode: this.roomCode,
      peerId,
    });
    for (const handler of this.#joinHandlers) {
      handler(peerId);
    }
  }

  #peerLeft(peerId: string) {
    if (this.#peers.delete(peerId) === false) {
      return;
    }
    this.#onEvent?.({
      type: "peer-left",
      scope: "transport",
      timestamp: this.#now(),
      roomCode: this.roomCode,
      peerId,
    });
    for (const handler of this.#leaveHandlers) {
      handler(peerId);
    }
  }

  /** Keep causes and relay details local to error subscribers. */
  #reportError(error: P2pTransportError) {
    const { code, message, peerId } = error;
    this.#onEvent?.({
      type: "transport-error",
      scope: "transport",
      timestamp: this.#now(),
      roomCode: this.roomCode,
      code,
      message,
      ...(peerId === undefined ? {} : { peerId }),
    });
    for (const handler of this.#errorHandlers) {
      handler(error);
    }
  }

  /** Preserves a setup failure before any errors from closing the transport. */
  async #close(...errors: unknown[]) {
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
