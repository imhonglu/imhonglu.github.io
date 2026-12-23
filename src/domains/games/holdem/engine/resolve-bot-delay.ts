// cspell:words holdem
import { HOLDEM_PACING_PROFILES, HOLDEM_SPEEDS } from "../constants/pacing.ts";
import type { HoldemSpeed } from "../constants/pacing.ts";
import type { GameState, LegalActions } from "../types/game.ts";

/** Checks whether a stored preference names a supported pacing preset. */
export function isHoldemSpeed(value: unknown): value is HoldemSpeed {
  return HOLDEM_SPEEDS.some((speed) => speed === value);
}

/** Table context and timing options for one bot decision. */
export interface ResolveBotDelayInput {
  readonly state: Pick<GameState, "pot" | "currentBet" | "config" | "seats">;
  readonly legalActions: Pick<LegalActions, "callAmount">;
  readonly speed: HoldemSpeed;
  /** Allows time to read the newly revealed board before the bot acts. */
  readonly isNewStreet?: boolean;
  /** Overrides all pacing, including random variation and the board pause. */
  readonly explicitDelayMs?: number;
  /**
   * Supplies a draw for the decision time, clamped to the unit interval.
   *
   * @defaultValue `Math.random`
   */
  readonly rng?: () => number;
}

/** Returns the delay in milliseconds before a bot acts on the current bet. */
export function resolveBotDelay(input: ResolveBotDelayInput): number {
  const { explicitDelayMs } = input;
  if (explicitDelayMs !== undefined) {
    return explicitDelayMs;
  }

  const { state, legalActions, speed, isNewStreet, rng = Math.random } = input;
  const profile = HOLDEM_PACING_PROFILES[speed];
  const { callAmount } = legalActions;
  const isHeavy =
    callAmount > 0 &&
    (callAmount >= Math.max(state.pot * 0.45, state.config.bigBlind * 4) ||
      state.seats.some((seat) => seat.isAllIn && seat.hasFolded === false));
  const isQuick = callAmount === 0 && state.currentBet === 0;
  const decisionMs = isHeavy
    ? profile.botHeavyMs
    : isQuick
      ? profile.botQuickMs
      : profile.botBaseMs;
  const unit = Math.min(1, Math.max(0, rng()));

  return (
    Math.round(decisionMs * (0.88 + unit * 0.24)) +
    (isNewStreet === true ? profile.streetBeatMs : 0)
  );
}
