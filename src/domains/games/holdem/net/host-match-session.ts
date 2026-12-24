// cspell:words holdem preflop
import { MAX_SEATS, MIN_SEATS } from "../constants/holdem.ts";
import { DEFAULT_HOLDEM_SPEED } from "../constants/pacing.ts";
import type { HoldemSpeed } from "../constants/pacing.ts";
import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { decideBotAction } from "../engine/decide-bot-action.ts";
import { forfeitSeat } from "../engine/forfeit-seat.ts";
import { getLegalActions } from "../engine/get-legal-actions.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import { resolveBotDelay } from "../engine/resolve-bot-delay.ts";
import { startNextHand } from "../engine/start-next-hand.ts";
import type {
  GameState,
  LegalActions,
  MatchConfig,
  PlayerAction,
  SeatTableView,
} from "../types/game.ts";
import type { HoldemEvent, HoldemObserver } from "../types/observability.ts";
import type { HostToClientMessage, LobbySeatInfo, LobbySnapshot } from "../types/p2p-protocol.ts";
import { parseClientToHostMessage } from "./parse-client-to-host-message.ts";
import { sanitizeDisplayName } from "./sanitize-display-name.ts";
import { serializeP2pMessage } from "./serialize-p2p-message.ts";
import type { P2pTransport, P2pTransportError } from "./trystero-transport.ts";

/** Room membership, the host's own table projection and local connection health. */
export interface HostSessionSnapshot {
  readonly roomCode: string;
  readonly selfPeerId: string;
  readonly lobby: LobbySnapshot;
  readonly view: SeatTableView | null;
  readonly legalActions: LegalActions | null;
  readonly statusMessage: string | null;
  readonly error: P2pTransportError | null;
}

/** Supplies the host connection, observers and optional game settings. */
export interface HostSessionOptions {
  /** The session leaves this connection when closed. */
  readonly transport: P2pTransport;
  readonly hostName: string;
  /** Receives the initial snapshot and subsequent host-visible changes. */
  readonly onUpdate: (snapshot: HostSessionSnapshot) => void;
  /** Receives public diagnostics without cards or transport causes. */
  readonly onEvent?: HoldemObserver;
  /**
   * Clock for event timestamps in milliseconds.
   *
   * @defaultValue `Date.now`
   */
  readonly now?: () => number;
  readonly config?: Partial<MatchConfig>;
  /**
   * Initial pacing preset for host-controlled bots.
   *
   * @defaultValue `"normal"`
   */
  readonly speed?: HoldemSpeed;
  /** Fixed delay in milliseconds overriding the pacing preset for every bot turn. */
  readonly botDelayMs?: number;
  /**
   * Random number generator for dealing cards, pacing and choosing bot actions.
   *
   * @defaultValue `Math.random`
   */
  readonly rng?: () => number;
}

function isGuest(seat: LobbySeatInfo) {
  return seat.kind === "human" && seat.isHost === false;
}

/** Owns the authoritative game and sends each connected guest a private projection. */
export class HostMatchSession {
  readonly #transport: P2pTransport;
  readonly #onUpdate: HostSessionOptions["onUpdate"];
  readonly #onEvent: HoldemObserver | undefined;
  readonly #now: () => number;
  readonly #config: Partial<MatchConfig> | undefined;
  readonly #botDelayMs: number | undefined;
  readonly #rng: () => number;
  readonly #unsubscribes: (() => void)[] = [];
  #seats: readonly LobbySeatInfo[];
  #speed: HoldemSpeed;
  #state: GameState | null = null;
  #actionSeq = 0;
  #isInitialized = false;
  #statusMessage: string | null = null;
  #error: P2pTransportError | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #pendingStreetBeat = false;
  #closing: Promise<void> | undefined;

  /**
   * Takes ownership of the connection after admitting peers already in the room.
   *
   * @throws `AggregateError` synchronously if initialization and rollback both fail.
   */
  constructor(options: HostSessionOptions) {
    const { transport, hostName, onUpdate, onEvent, now, config, speed, botDelayMs, rng } = options;
    this.#transport = transport;
    this.#onUpdate = onUpdate;
    this.#onEvent = onEvent;
    this.#now = now ?? Date.now;
    this.#config = config;
    this.#speed = speed ?? DEFAULT_HOLDEM_SPEED;
    this.#botDelayMs = botDelayMs;
    this.#rng = rng ?? Math.random;
    this.#seats = [
      {
        id: transport.selfPeerId,
        name: sanitizeDisplayName(hostName, "Host"),
        kind: "human",
        isHost: true,
      },
    ];

    try {
      this.#unsubscribes.push(transport.onError((error) => this.#reportError(error)));
      this.#unsubscribes.push(transport.onPeerLeave((id) => this.#leave(id)));
      this.#unsubscribes.push(transport.onMessage((raw, id) => this.#receive(raw, id)));
      this.#onUpdate(this.getSnapshot());
      this.#unsubscribes.push(transport.onPeerJoin((id) => this.#join(id)));
      this.#isInitialized = true;
    } catch (error) {
      const errors = this.#unsubscribe(error);
      if (errors.length > 1) {
        throw new AggregateError(errors, "Failed to initialize host match session.");
      }
      throw error;
    }
  }

  /** Returns the host's current lobby and seat view without exposing the deck. */
  getSnapshot(): HostSessionSnapshot {
    const { roomCode, selfPeerId } = this.#transport;
    const state = this.#state;
    return {
      roomCode,
      selfPeerId,
      lobby: {
        roomCode,
        hostPeerId: selfPeerId,
        status: state === null ? "waiting" : "playing",
        maxSeats: MAX_SEATS,
        seats: this.#seats,
      },
      view: state && projectTableView(state, selfPeerId),
      legalActions: state && getLegalActions(state, selfPeerId),
      statusMessage: this.#statusMessage,
      error: this.#error,
    };
  }

  /** Updates the host's display name while waiting in the lobby. */
  setHostName(name: string): boolean {
    if (this.#closing || this.#state) {
      return false;
    }
    this.#seats = this.#seats.map((seat) =>
      seat.isHost ? { ...seat, name: sanitizeDisplayName(name, "Host") } : seat,
    );
    this.#publishLobby();
    return true;
  }

  /** Restarts a pending bot delay at the new speed without republishing the table. */
  setSpeed(speed: HoldemSpeed): void {
    if (this.#closing || this.#speed === speed) {
      return;
    }

    this.#speed = speed;
    if (this.#timer !== undefined && this.#state) {
      this.#cancelTimer();
      this.#scheduleBot(this.#state);
    }
  }

  /** Adds a bot with an unused seat ID if there is room before the match. */
  addBot(): boolean {
    if (this.#closing || this.#state || this.#seats.length >= MAX_SEATS) {
      return false;
    }

    let index = 1;
    while (this.#seats.some(({ id }) => id === `bot-${index}`)) {
      index++;
    }
    this.#seats = [
      ...this.#seats,
      { id: `bot-${index}`, name: `Bot ${index}`, kind: "bot", isHost: false },
    ];
    this.#publishLobby();
    return true;
  }

  /** Removes the named bot or the last bot in the waiting lobby. */
  removeBot(botId?: string): boolean {
    if (this.#closing || this.#state) {
      return false;
    }
    const bot = this.#seats.findLast(
      ({ kind, id }) => kind === "bot" && (botId === undefined || id === botId),
    );
    if (bot === undefined) {
      return false;
    }
    this.#seats = this.#seats.filter((seat) => seat !== bot);
    this.#publishLobby();
    return true;
  }

  /** Deals the first hand once the waiting lobby has enough seats. */
  startMatch(): boolean {
    if (this.#closing || this.#state || this.#seats.length < MIN_SEATS) {
      return false;
    }

    return this.#beginMatch();
  }

  /** Resets stacks and deals hand one only if the match ended and enough seats remain connected. */
  rematch(): boolean {
    if (
      this.#closing ||
      this.#state === null ||
      this.#state.matchWinnerId === null ||
      this.#seats.length < MIN_SEATS
    ) {
      return false;
    }

    return this.#beginMatch();
  }

  /** Keeps the action sequence increasing across matches in the same room. */
  #beginMatch() {
    this.#cancelTimer();
    const state = createMatch(this.#seats, this.#config, this.#rng);
    this.#state = state;
    this.#actionSeq++;
    this.#pendingStreetBeat = false;
    this.#statusMessage = null;
    this.#emit({
      ...this.#context(),
      type: "match-started",
      handNumber: state.handNumber,
      seatCount: state.seats.length,
    });
    this.#publishTable(state);
    return true;
  }

  /** Returns whether the host's decision was accepted for the current hand. */
  submitAction(action: PlayerAction): boolean {
    if (this.#closing || this.#state === null) {
      return false;
    }
    return this.#act(
      this.#transport.selfPeerId,
      this.#state.handNumber,
      this.#actionSeq,
      action,
      "host",
    );
  }

  /** Deals again after settlement unless the match already has a winner. */
  nextHand(): boolean {
    const state = this.#state;
    if (this.#closing || state === null || state.result === null || state.matchWinnerId !== null) {
      return false;
    }
    this.#state = startNextHand(state, this.#rng);
    this.#actionSeq++;
    this.#pendingStreetBeat = false;
    this.#statusMessage = null;
    this.#publishTable(this.#state);
    return true;
  }

  /** Ends play and retains only connected players and bots in the lobby. */
  returnToLobby(): boolean {
    if (this.#closing || this.#state === null) {
      return false;
    }
    this.#cancelTimer();
    this.#state = null;
    this.#pendingStreetBeat = false;
    this.#statusMessage = null;
    this.#publishLobby();
    return true;
  }

  /**
   * Stops accepting input immediately and shares one shutdown across callers.
   *
   * @throws The promise rejects with the original error if one cleanup step fails.
   * @throws `AggregateError` - If several steps fail, the promise rejects with all errors in order.
   */
  close(): Promise<void> {
    if (this.#closing === undefined) {
      const errors: unknown[] = [];
      this.#closing = Promise.resolve().then(() => this.#finishClose(errors));
      this.#cancelTimer();
      errors.push(...this.#unsubscribe());
    }
    return this.#closing;
  }

  #context(): { scope: "host"; roomCode: string; timestamp: number } {
    return { scope: "host", roomCode: this.#transport.roomCode, timestamp: this.#now() };
  }

  /** Only initialization and shutdown depend on successful observer delivery. */
  #emit(event: HoldemEvent) {
    try {
      this.#onEvent?.(event);
    } catch (error) {
      if (!this.#isInitialized) {
        throw error;
      }
    }
  }

  #guest(peerId: string) {
    return this.#seats.find((seat) => seat.id === peerId && isGuest(seat));
  }

  /** Keeps causes local even if the transport reports a failed private delivery. */
  #reportError(error: P2pTransportError) {
    this.#error = error;
    const { code, message, peerId } = error;
    this.#emit({
      ...this.#context(),
      type: "transport-error",
      code,
      message,
      ...(peerId === undefined ? {} : { peerId }),
    });
    this.#onUpdate(this.getSnapshot());
  }

  /** Accepts either arrival order for the peer announcement and its hello. */
  #join(peerId: string, name?: string) {
    const seat = this.#seats.find(({ id }) => id === peerId);
    if (seat && isGuest(seat)) {
      if (name === undefined) {
        return;
      }
      if (this.#state) {
        this.#sendTable(this.#state, peerId);
        return;
      }
      this.#seats = this.#seats.map((item) => (item === seat ? { ...seat, name } : item));
    } else {
      if (this.#state || seat || this.#seats.length >= MAX_SEATS) {
        const code = this.#state ? "match-in-progress" : "room-full";
        const reason = this.#state ? "A match is already in progress." : "The room is full.";
        this.#emit({ ...this.#context(), type: "peer-rejected", peerId, code, reason });
        void this.#send(peerId, { type: "notice", code, message: reason });
        return;
      }
      this.#seats = [
        ...this.#seats,
        { id: peerId, name: name ?? "Guest", kind: "human", isHost: false },
      ];
      this.#emit({ ...this.#context(), type: "peer-joined", peerId });
    }
    this.#publishLobby();
  }

  /** Removes delivery rights immediately but keeps forfeited chips in the hand. */
  #leave(peerId: string) {
    const seat = this.#guest(peerId);
    if (seat === undefined) {
      return;
    }
    this.#seats = this.#seats.filter((item) => item !== seat);
    const previous = this.#state;
    const state = previous && forfeitSeat(previous, peerId);
    this.#state = state;
    if (state !== previous) {
      this.#actionSeq++;
    }
    if (state) {
      this.#statusMessage = `${seat.name} left the table.`;
    }

    this.#emit({ ...this.#context(), type: "peer-left", peerId });
    if (previous === null || state === null) {
      this.#publishLobby();
      return;
    }

    if (state.log.length > previous.log.length) {
      this.#emit({
        ...this.#context(),
        type: "seat-forfeited",
        seatId: peerId,
        handNumber: state.handNumber,
      });
    }
    this.#publishTable(state, previous);
  }

  #receive(raw: string, peerId: string) {
    const message = parseClientToHostMessage(raw);
    if (message === null) {
      this.#emit({
        ...this.#context(),
        type: "message-dropped",
        peerId,
        reason: "Malformed client message.",
      });
    } else if (message.type === "hello") {
      this.#join(peerId, message.name);
    } else {
      this.#act(peerId, message.handNumber, message.actionSeq, message.action, "guest");
    }
  }

  /** Checks sender identity and turn freshness before delegating legality to the engine. */
  #act(
    seatId: string,
    handNumber: number,
    actionSeq: number,
    action: PlayerAction,
    source: "host" | "guest" | "bot",
  ) {
    const state = this.#state;
    const reject = (code: "not-your-turn" | "illegal-action", reason: string) => {
      this.#emit({
        ...this.#context(),
        type: "action-rejected",
        handNumber,
        seatId,
        code,
        reason,
      });
      if (source === "guest") {
        void this.#send(seatId, { type: "notice", code, message: reason });
      }
      return false;
    };

    if (
      state === null ||
      state.handNumber !== handNumber ||
      actionSeq !== this.#actionSeq ||
      state.actingSeatId !== seatId ||
      (source === "guest" && this.#guest(seatId) === undefined)
    ) {
      return reject("not-your-turn", "It is not your turn in this hand.");
    }

    let next: GameState;
    try {
      next = applyAction(state, action, seatId);
    } catch (error) {
      return reject("illegal-action", error instanceof Error ? error.message : String(error));
    }
    this.#state = next;
    this.#actionSeq++;
    this.#statusMessage = null;
    this.#emit({
      ...this.#context(),
      type: source === "bot" ? "bot-acted" : "action-applied",
      handNumber,
      seatId,
      actionType: action.type,
    });
    this.#publishTable(next, state);
    return true;
  }

  /** A synchronous reply can replace the lobby before the next delivery. */
  #publishLobby() {
    if (this.#closing || this.#state) {
      return;
    }
    const seats = this.#seats;
    const snapshot = this.getSnapshot();
    this.#onUpdate(snapshot);
    for (const seat of seats) {
      if (this.#closing || seats !== this.#seats || this.#state !== null) {
        return;
      }
      if (isGuest(seat)) {
        void this.#send(seat.id, { type: "lobby", lobby: snapshot.lobby });
      }
    }
  }

  /** Reports each settlement once, including hands settled by blinds or a departure. */
  #publishTable(state: GameState, previous?: GameState) {
    const seats = this.#seats;
    const { result, handNumber } = state;
    if (result && result !== previous?.result) {
      this.#emit({
        ...this.#context(),
        type: "hand-settled",
        handNumber,
        reason: result.reason,
        potAwarded: result.potAwarded,
        winners: [...result.winners],
      });
    }
    if (this.#closing || state !== this.#state) {
      return;
    }

    this.#cancelTimer();
    this.#pendingStreetBeat =
      previous !== undefined && previous.street !== state.street && state.street !== "preflop";
    this.#onUpdate(this.getSnapshot());
    for (const seat of seats) {
      if (this.#closing || seats !== this.#seats || state !== this.#state) {
        return;
      }
      if (isGuest(seat)) {
        this.#sendTable(state, seat.id);
      }
    }

    if (this.#closing === undefined && state === this.#state && seats === this.#seats) {
      this.#scheduleBot(state);
    }
  }

  /** Adds reading time only when a table transition reveals a new board. */
  #scheduleBot(state: GameState) {
    const bot = this.#seats.find(({ id, kind }) => id === state.actingSeatId && kind === "bot");
    if (bot === undefined) {
      return;
    }

    const legalActions = getLegalActions(state, bot.id);
    const delayMs = resolveBotDelay({
      state,
      legalActions,
      speed: this.#speed,
      isNewStreet: this.#pendingStreetBeat,
      explicitDelayMs: this.#botDelayMs,
      rng: this.#rng,
    });
    const actionSeq = this.#actionSeq;
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      const action = decideBotAction(projectTableView(state, bot.id), legalActions, this.#rng);
      this.#act(bot.id, state.handNumber, actionSeq, action, "bot");
    }, delayMs);
  }

  /** Rebuilds both cards and action limits for the destination seat on every send. */
  #sendTable(state: GameState, guestId: string) {
    void this.#send(guestId, {
      type: "table-state",
      actionSeq: this.#actionSeq,
      view: projectTableView(state, guestId),
      legalActions: getLegalActions(state, guestId),
      statusMessage: this.#statusMessage,
    });
  }

  async #send(peerId: string, message: HostToClientMessage) {
    try {
      await this.#transport.sendTo(peerId, serializeP2pMessage(message));
    } catch (cause) {
      this.#reportError({
        code: "send-failed",
        message: cause instanceof Error ? cause.message : String(cause),
        peerId,
        cause,
      });
    }
  }

  #cancelTimer() {
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  /** Preserve any setup failure before the errors from releasing subscriptions. */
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

  /** Lets every guest receive a final notice even when another delivery fails. */
  async #finishClose(errors: unknown[]) {
    await Promise.allSettled(
      this.#seats.filter(isGuest).map(({ id }) =>
        this.#send(id, {
          type: "notice",
          code: "host-closed",
          message: "The host closed the room.",
        }),
      ),
    );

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
      throw new AggregateError(errors, "Failed to close host match session.");
    }
  }
}
