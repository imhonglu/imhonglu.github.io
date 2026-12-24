// cspell:words holdem
import { HOLDEM_SPEEDS } from "../constants/pacing.ts";
import type { HoldemSpeed } from "../constants/pacing.ts";

/** 저장된 진행 속도를 지원하는지 확인합니다. */
export function isHoldemSpeed(value: unknown): value is HoldemSpeed {
  return HOLDEM_SPEEDS.some((speed) => speed === value);
}
