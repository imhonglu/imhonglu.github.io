// cspell:words Doherty Johansen Pichlmair holdem
/** Selectable game pacing presets controlling bot cadence and animation timing. */
export const HOLDEM_SPEEDS = ["slow", "normal", "fast"] as const;

/** One of the supported Hold'em pacing presets. */
export type HoldemSpeed = (typeof HOLDEM_SPEEDS)[number];

/** Default table pacing balanced for readable card deals and natural bot cadence. */
export const DEFAULT_HOLDEM_SPEED: HoldemSpeed = "normal";

/** Browser localStorage keys used for table preferences. */
export const HOLDEM_STORAGE_KEYS = {
  speed: "holdem:speed",
  muted: "holdem:muted",
  hint: "holdem:hint",
  tracker: "holdem:tracker",
} as const;

/** Timing values in milliseconds for bot decisions and staged visual reveals. */
export interface HoldemPacingProfile {
  /** Bot pause for low-stakes checks or routine spots. */
  readonly botQuickMs: number;
  /** Baseline bot pause for standard calls and opening bets. */
  readonly botBaseMs: number;
  /** Extended bot pause when facing a large bet, raise, or all-in. */
  readonly botHeavyMs: number;
  /** Extra breathing room added right after a new street opens. */
  readonly streetBeatMs: number;
  /** Stagger interval between consecutive newly dealt cards. */
  readonly cardStaggerMs: number;
  /** Duration in milliseconds of one opponent hole card's 3D flip at showdown. */
  readonly revealDurationMs: number;
  /** Milliseconds between the first flips of consecutive revealing opponents. */
  readonly revealSeatStaggerMs: number;
  /** Milliseconds between the starts of one opponent's first and second flips. */
  readonly revealCardStaggerMs: number;
  /** Interval between Flop, Turn, and River reveals during a multi-street runout. */
  readonly runoutStreetMs: number;
  /** Pause after the final board deal or hole card flip before settlement emphasis and audio. */
  readonly settleLeadMs: number;
}

/**
 * Pacing profiles grounded in poker turn-cadence UX and HCI response thresholds
 * (Nielsen 0.1s/1.0s limits, Doherty 400ms flow window, Pichlmair & Johansen game feel).
 */
export const HOLDEM_PACING_PROFILES = {
  slow: {
    botQuickMs: 900,
    botBaseMs: 1200,
    botHeavyMs: 1650,
    streetBeatMs: 800,
    cardStaggerMs: 145,
    revealDurationMs: 420,
    revealSeatStaggerMs: 240,
    revealCardStaggerMs: 90,
    runoutStreetMs: 1000,
    settleLeadMs: 450,
  },
  normal: {
    botQuickMs: 620,
    botBaseMs: 850,
    botHeavyMs: 1180,
    streetBeatMs: 550,
    cardStaggerMs: 110,
    revealDurationMs: 340,
    revealSeatStaggerMs: 180,
    revealCardStaggerMs: 70,
    runoutStreetMs: 720,
    settleLeadMs: 340,
  },
  fast: {
    botQuickMs: 300,
    botBaseMs: 420,
    botHeavyMs: 560,
    streetBeatMs: 260,
    cardStaggerMs: 65,
    revealDurationMs: 220,
    revealSeatStaggerMs: 110,
    revealCardStaggerMs: 45,
    runoutStreetMs: 360,
    settleLeadMs: 180,
  },
} satisfies Record<HoldemSpeed, HoldemPacingProfile>;
