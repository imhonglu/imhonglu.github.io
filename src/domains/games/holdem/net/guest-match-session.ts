import type { LegalActions, PlayerAction, SeatTableView } from "../types/game.ts";
import type { HoldemObserver } from "../types/observability.ts";
import type { ClientToHostMessage, LobbySnapshot, P2pNoticeCode } from "../types/p2p-protocol.ts";
import { parseClientToHostMessage } from "./parse-client-to-host-message.ts";
import { parseHostToClientMessage } from "./parse-host-to-client-message.ts";
import { sanitizeDisplayName } from "./sanitize-display-name.ts";
import { serializeP2pMessage } from "./serialize-p2p-message.ts";
import type { P2pTransport, P2pTransportError } from "./trystero-transport.ts";

/** Describes the latest admission, action or disconnection notice. */
interface P2pNotice {
  /** Identifies the condition reported to the guest. */
  readonly code: P2pNoticeCode;
  /** Human-readable reason for the notice. */
  readonly message: string;
}

/** Tracks discovery, admission and loss of the host. */
type GuestConnectionState = "connecting" | "connected" | "host-disconnected" | "rejected";

/** The guest's room membership, seat projection and latest local transport failure. */
export interface GuestSessionSnapshot {
  /** Invitation code of the connected transport. */
  readonly roomCode: string;
  /** Local peer identifier used for turn ownership. */
  readonly selfPeerId: string;
  /** Current admission and connectivity state. */
  readonly connectionState: GuestConnectionState;
  /** Pinned sender of the first valid lobby, retained after disconnection. */
  readonly hostPeerId: string | null;
  /** Latest membership and match status from the host. */
  readonly lobby: LobbySnapshot | null;
  /** Table projected for this guest, cleared when the lobby returns to waiting. */
  readonly view: SeatTableView | null;
  /** Decisions offered by the host for the current view. */
  readonly legalActions: LegalActions | null;
  /** Host-provided status accompanying the table. */
  readonly statusMessage: string | null;
  /** Most recent notice, cleared on the next table update. */
  readonly notice: P2pNotice | null;
  /** Local failure details, including the original cause when available. */
  readonly error: P2pTransportError | null;
}

/** Supplies the guest's connection, identity and observers. */
export interface GuestSessionOptions {
  /** The session takes ownership of this connection after construction. */
  readonly transport: P2pTransport;
  /** Blank names default to Guest. */
  readonly playerName: string;
  /** Receives the initial snapshot and subsequent changes. */
  readonly onUpdate: (snapshot: GuestSessionSnapshot) => void;
  /** Receives public diagnostics without private table data. */
  readonly onEvent?: HoldemObserver;
  /**
   * Clock for event timestamps in milliseconds.
   *
   * @defaultValue `Date.now`
   */
  readonly now?: () => number;
}

/** Pins the first self-identifying lobby sender and manages one guest seat. */
export class GuestMatchSession {
  readonly #transport: P2pTransport;
  readonly #playerName: string;
  readonly #onUpdate: GuestSessionOptions["onUpdate"];
  readonly #onEvent: HoldemObserver | undefined;
  readonly #now: () => number;
  readonly #greetedPeers = new Set<string>();
  readonly #unsubscribes: (() => void)[] = [];
  #snapshot: GuestSessionSnapshot;
  #currentActionSeq: number | null = null;
  #pendingActionSeq: number | null = null;
  #closing: Promise<void> | undefined;

  /**
   * Publishes the connecting state and starts discovery among current and future peers.
   *
   * @throws `AggregateError` synchronously if subscription setup and rollback both fail.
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
      notice: null,
      error: null,
    };
    this.#onUpdate(this.#snapshot);

    try {
      this.#unsubscribes.push(
        transport.onError((error) => {
          // Trystero reports delivery failures here and resolves sendTo without a sequence.
          if (error.code === "send-failed" && error.peerId === this.#snapshot.hostPeerId) {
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
      // Replaying peers can synchronously deliver a reply to hello.
      this.#unsubscribes.push(
        transport.onPeerJoin((peerId) => {
          const { connectionState, hostPeerId } = this.#snapshot;
          if (connectionState === "connecting" && hostPeerId === null) {
            this.#greet(peerId);
          }
        }),
      );
    } catch (error) {
      const errors = this.#unsubscribe(error);
      if (errors.length > 1) {
        throw new AggregateError(errors, "Failed to initialize guest match session.");
      }
      throw error;
    }
  }

  /** Returns the latest snapshot published to the guest. */
  getSnapshot(): GuestSessionSnapshot {
    return this.#snapshot;
  }

  /** Submits at most one pending action for the current table update. */
  submitAction(action: PlayerAction): boolean {
    const { connectionState, hostPeerId, selfPeerId, view } = this.#snapshot;
    if (
      this.#closing !== undefined ||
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

    const { handNumber } = view;
    // A synchronous reply may already unlock the next turn before sendTo returns.
    this.#pendingActionSeq = this.#currentActionSeq;
    void this.#send(hostPeerId, {
      type: "action",
      handNumber,
      actionSeq: this.#currentActionSeq,
      action,
    });
    this.#onEvent?.({
      ...this.#context(),
      type: "action-submitted",
      handNumber,
      seatId: selfPeerId,
      actionType: action.type,
    });
    return true;
  }

  /**
   * Stops receiving updates and shares one transport shutdown across all callers.
   *
   * @throws The promise rejects with the original error if one cleanup step fails.
   * @throws `AggregateError` - If several steps fail, the promise rejects with all errors in order.
   */
  close(): Promise<void> {
    this.#currentActionSeq = null;
    this.#pendingActionSeq = null;
    this.#closing ??= this.#close();
    return this.#closing;
  }

  #context(): { scope: "guest"; roomCode: string; timestamp: number } {
    return { scope: "guest", roomCode: this.#snapshot.roomCode, timestamp: this.#now() };
  }

  #update(changes: Partial<GuestSessionSnapshot>) {
    this.#snapshot = { ...this.#snapshot, ...changes };
    this.#onUpdate(this.#snapshot);
  }

  /** Mark the peer before sending so a synchronous lobby reply cannot repeat the greeting. */
  #greet(peerId: string) {
    if (this.#greetedPeers.has(peerId) || this.#closing !== undefined) {
      return;
    }

    this.#greetedPeers.add(peerId);
    void this.#send(peerId, { type: "hello", name: this.#playerName });
  }

  /** A delayed delivery failure must not unlock a newer turn. */
  async #send(peerId: string, message: ClientToHostMessage) {
    try {
      await this.#transport.sendTo(peerId, serializeP2pMessage(message));
    } catch (cause) {
      if (message.type === "action" && this.#pendingActionSeq === message.actionSeq) {
        this.#pendingActionSeq = null;
      }
      this.#reportError({
        code: "send-failed",
        peerId,
        message: cause instanceof Error ? cause.message : String(cause),
        cause,
      });
    }
  }

  #drop(peerId: string, reason: string) {
    this.#onEvent?.({ ...this.#context(), type: "message-dropped", peerId, reason });
  }

  /** Distinguish ordinary guest traffic from malformed packets and forged host updates. */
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
        const { view, legalActions, statusMessage } = message;
        if (view.viewerSeatId !== null && view.viewerSeatId !== selfPeerId) {
          this.#drop(peerId, "Mismatched viewerSeatId in table state.");
          return;
        }
        this.#currentActionSeq = message.actionSeq;
        this.#pendingActionSeq = null;
        this.#update({ view, legalActions, statusMessage, notice: null });
        return;
      }
      case "notice":
        this.#receiveNotice(peerId, message.code, message.message);
    }
  }

  /** Pin the host before greeting it and discard the previous hand on return to the lobby. */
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
        ? { view: null, legalActions: null, statusMessage: null }
        : {}),
    });
    if (hostPeerId === null) {
      this.#onEvent?.({
        ...this.#context(),
        type: "host-discovered",
        hostPeerId: lobby.hostPeerId,
      });
      this.#greet(lobby.hostPeerId);
    }
  }

  /** Route host notices to admission, connection or turn diagnostics. */
  #receiveNotice(peerId: string, code: P2pNoticeCode, message: string) {
    const notice = { code, message };
    switch (code) {
      case "room-full":
      case "match-in-progress":
        this.#update({ connectionState: "rejected", notice });
        this.#onEvent?.({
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
        this.#onEvent?.({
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

  #disconnect(hostPeerId: string, reason: string) {
    this.#currentActionSeq = null;
    this.#pendingActionSeq = null;
    this.#update({
      connectionState: "host-disconnected",
      notice: { code: "host-closed", message: reason },
    });
    this.#onEvent?.({ ...this.#context(), type: "host-disconnected", hostPeerId, reason });
  }

  /** Keep the cause and relay configuration local to the guest. */
  #reportError(error: P2pTransportError) {
    const { code, message, peerId } = error;
    this.#update({ error });
    this.#onEvent?.({
      ...this.#context(),
      type: "transport-error",
      code,
      message,
      ...(peerId === undefined ? {} : { peerId }),
    });
  }

  /** Keeps any setup failure ahead of errors from releasing subscriptions in reverse order. */
  #unsubscribe(...errors: unknown[]) {
    for (const unsubscribe of this.#unsubscribes.reverse()) {
      try {
        unsubscribe();
      } catch (error) {
        errors.push(error);
      }
    }
    this.#unsubscribes.length = 0;
    return errors;
  }

  async #close() {
    const errors = this.#unsubscribe();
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
