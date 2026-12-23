// cspell:words holdem
import { HOLDEM_SPEEDS } from "../constants/pacing.ts";
import type { HoldemSpeed } from "../constants/pacing.ts";

/** Checks whether a stored preference names a supported pacing preset. */
export function isHoldemSpeed(value: unknown): value is HoldemSpeed {
  return HOLDEM_SPEEDS.some((speed) => speed === value);
}
