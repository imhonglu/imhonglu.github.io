// cspell:words holdem preflop
import { DEFAULT_HOLDEM_SPEED } from "../constants/pacing.ts";
import type { HoldemSpeed } from "../constants/pacing.ts";
import { SOLO_SEAT_COUNTS, type SoloSeatCount } from "../constants/solo-seat-counts.ts";
import type {
  GameState,
  LegalActions,
  MatchConfig,
  PlayerAction,
  SeatId,
  SeatSetup,
  SeatTableView,
} from "../types/game.ts";
import type { HoldemObserver } from "../types/observability.ts";
import { applyAction } from "./apply-action.ts";
import { createMatch } from "./create-match.ts";
import { decideBotAction } from "./decide-bot-action.ts";
import { getLegalActions } from "./get-legal-actions.ts";
import { projectTableView } from "./project-table-view.ts";
import { resolveBotDelay } from "./resolve-bot-delay.ts";
import { startNextHand } from "./start-next-hand.ts";

export type { SoloSeatCount };

/** The human seat in every solo match. */
const SOLO_PLAYER_ID = "player";

/** The player's view and available decisions at one point in the session. */
export interface SoloSessionSnapshot {
  readonly seatCount: SoloSeatCount;
  readonly speed: HoldemSpeed;
  readonly view: SeatTableView;
  readonly legalActions: LegalActions;
  readonly isPaused: boolean;
}

/** Initial table settings, timing, randomness and observers for a solo session. */
export interface SoloMatchSessionOptions {
  /**
   * Number of seats at the first table, including the human player.
   *
   * @defaultValue `2`
   */
  readonly initialSeatCount?: SoloSeatCount;
  readonly config?: Partial<MatchConfig>;
  /**
   * Initial pacing preset, retained across hands and matches.
   *
   * @defaultValue `"normal"`
   */
  readonly initialSpeed?: HoldemSpeed;
  /** Fixed delay in milliseconds overriding the pacing preset for every bot turn. */
  readonly botDelayMs?: number;
  /**
   * Random number generator for dealing cards, pacing and choosing bot actions.
   *
   * @defaultValue `Math.random`
   */
  readonly rng?: () => number;
  /**
   * Clock for event timestamps in milliseconds.
   *
   * @defaultValue `Date.now`
   */
  readonly now?: () => number;
  readonly onUpdate?: (snapshot: SoloSessionSnapshot) => void;
  /** Only match start and session closure propagate observer errors. */
  readonly onEvent?: HoldemObserver;
}

/** Owns the private match state and schedules one bot decision at a time. */
export class SoloMatchSession {
  #state: GameState;
  #seatCount: SoloSeatCount;
  #speed: HoldemSpeed;
  #pendingStreetBeat = false;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #paused = false;
  #disposed = false;
  readonly #config: Partial<MatchConfig> | undefined;
  readonly #botDelayMs: number | undefined;
  readonly #rng: () => number;
  readonly #now: () => number;
  readonly #onUpdate: SoloMatchSessionOptions["onUpdate"];
  readonly #onLifecycleEvent: HoldemObserver | undefined;
  readonly #onHandEvent: HoldemObserver | undefined;

  /** Starts a match and immediately publishes the initial player view. */
  constructor(options: SoloMatchSessionOptions = {}) {
    this.#seatCount = options.initialSeatCount ?? SOLO_SEAT_COUNTS[0];
    this.#config = options.config;
    this.#speed = options.initialSpeed ?? DEFAULT_HOLDEM_SPEED;
    this.#botDelayMs = options.botDelayMs;
    this.#rng = options.rng ?? Math.random;
    this.#now = options.now ?? Date.now;
    this.#onUpdate = options.onUpdate;

    const { onEvent } = options;
    this.#onLifecycleEvent = onEvent;
    if (onEvent) {
      this.#onHandEvent = (event) => {
        try {
          onEvent(event);
        } catch {
          // A failed action observer must not suppress the settlement event.
        }
      };
    }

    this.#state = this.#createMatch(this.#seatCount);
    this.#publishMatchStart();
  }

  /** Projects the current table and legal actions for the human seat. */
  getSnapshot(): SoloSessionSnapshot {
    return {
      seatCount: this.#seatCount,
      speed: this.#speed,
      view: projectTableView(this.#state, SOLO_PLAYER_ID),
      legalActions: getLegalActions(this.#state, SOLO_PLAYER_ID),
      isPaused: this.#paused,
    };
  }

  /** Returns whether the engine accepted the player's decision. */
  submitAction(action: PlayerAction): boolean {
    if (this.#disposed || this.#paused || this.#state.actingSeatId === null) {
      return false;
    }

    return this.#applyAction(SOLO_PLAYER_ID, action);
  }

  /** Deals another hand only after settlement and before a match winner emerges. */
  nextHand(): boolean {
    if (
      this.#disposed ||
      this.#paused ||
      this.#state.result === null ||
      this.#state.matchWinnerId !== null
    ) {
      return false;
    }

    this.#state = startNextHand(this.#state, this.#rng);
    this.#pendingStreetBeat = false;
    this.#publishHand();
    return true;
  }

  /** Replaces the match while retaining the pause setting and session options. */
  newMatch(seatCount: SoloSeatCount = this.#seatCount): boolean {
    if (this.#disposed) {
      return false;
    }

    const state = this.#createMatch(seatCount);
    this.#cancelTimer();
    this.#seatCount = seatCount;
    this.#state = state;
    this.#publishMatchStart();
    return true;
  }

  /** Restarts a pending bot delay at the new speed without republishing the table. */
  setSpeed(speed: HoldemSpeed): void {
    if (this.#disposed || this.#speed === speed) {
      return;
    }

    this.#speed = speed;
    if (this.#timer !== undefined) {
      this.#cancelTimer();
      this.#scheduleBot();
    }
  }

  /** Suspends play or resumes with a full delay for the pending bot turn. */
  setPaused(paused: boolean): void {
    if (this.#disposed || this.#paused === paused) {
      return;
    }

    this.#paused = paused;
    if (paused) {
      this.#cancelTimer();
    }
    this.#update();
  }

  /** Cancels pending play and reports closure once. */
  dispose(): void {
    if (this.#disposed) {
      return;
    }

    this.#cancelTimer();
    this.#disposed = true;
    this.#onLifecycleEvent?.({ type: "session-closed", scope: "solo", timestamp: this.#now() });
  }

  #createMatch(seatCount: SoloSeatCount) {
    const seats: SeatSetup[] = [{ id: SOLO_PLAYER_ID, name: "Player", kind: "human" }];
    for (let index = 1; index < seatCount; index++) {
      seats.push({ id: `bot-${index}`, name: `Bot ${index}`, kind: "bot" });
    }

    return createMatch(seats, this.#config, this.#rng);
  }

  /** Announces a fresh deal without carrying over a previous board pause. */
  #publishMatchStart() {
    this.#pendingStreetBeat = false;
    this.#onLifecycleEvent?.({
      type: "match-started",
      scope: "solo",
      timestamp: this.#now(),
      handNumber: this.#state.handNumber,
      seatCount: this.#seatCount,
    });
    this.#publishHand();
  }

  /** Lets the engine validate turn ownership and retains the original rejection reason. */
  #applyAction(seatId: SeatId, action: PlayerAction): boolean {
    const { handNumber, street: previousStreet } = this.#state;
    try {
      this.#state = applyAction(this.#state, action, seatId);
    } catch (error) {
      if (seatId !== SOLO_PLAYER_ID || error instanceof Error === false) {
        throw error;
      }

      this.#onHandEvent?.({
        type: "action-rejected",
        scope: "solo",
        timestamp: this.#now(),
        handNumber,
        seatId,
        code: "illegal-action",
        reason: error.message,
      });
      return false;
    }

    this.#pendingStreetBeat =
      this.#state.street !== previousStreet && this.#state.street !== "preflop";
    this.#publishHand();
    return true;
  }

  /** Publishes a deal or decision before reporting the recorded action and settlement. */
  #publishHand() {
    const { result, handNumber, log } = this.#state;
    const lastAction = log.at(-1);
    this.#update();

    if (lastAction) {
      this.#onHandEvent?.({
        type: lastAction.actorId === SOLO_PLAYER_ID ? "action-applied" : "bot-acted",
        scope: "solo",
        timestamp: this.#now(),
        handNumber,
        seatId: lastAction.actorId,
        actionType: lastAction.action.type,
      });
    }

    if (result) {
      this.#onHandEvent?.({
        type: "hand-settled",
        scope: "solo",
        timestamp: this.#now(),
        handNumber,
        reason: result.reason,
        potAwarded: result.potAwarded,
        winners: [...result.winners],
      });
    }
  }

  /** Publishes the player view before scheduling the acting bot's decision. */
  #update() {
    this.#onUpdate?.(this.getSnapshot());
    this.#scheduleBot();
  }

  /** Preserves the board pause until the first action on the new street. */
  #scheduleBot() {
    const state = this.#state;
    const { actingSeatId } = state;
    if (
      this.#disposed ||
      this.#paused ||
      this.#timer !== undefined ||
      actingSeatId === null ||
      actingSeatId === SOLO_PLAYER_ID
    ) {
      return;
    }

    const legalActions = getLegalActions(state);
    const delayMs = resolveBotDelay({
      state,
      legalActions,
      speed: this.#speed,
      isNewStreet: this.#pendingStreetBeat,
      explicitDelayMs: this.#botDelayMs,
      rng: this.#rng,
    });
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      const action = decideBotAction(
        projectTableView(state, actingSeatId),
        legalActions,
        this.#rng,
      );
      this.#applyAction(actingSeatId, action);
    }, delayMs);
  }

  #cancelTimer() {
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }
}
