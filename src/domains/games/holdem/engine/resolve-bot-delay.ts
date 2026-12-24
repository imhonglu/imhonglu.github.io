// cspell:words holdem
import { HOLDEM_PACING_PROFILES } from "../constants/pacing.ts";
import type { HoldemSpeed } from "../constants/pacing.ts";
import type { GameState, LegalActions } from "../types/game.ts";

/** 봇이 한 번의 판단에 쓸 시간을 정하는 데 필요한 테이블 상태와 시간 옵션을 정의합니다. */
export interface ResolveBotDelayInput {
  readonly state: Pick<GameState, "pot" | "currentBet" | "config" | "seats">;
  readonly legalActions: Pick<LegalActions, "callAmount">;
  readonly speed: HoldemSpeed;
  /** 봇이 행동하기 전에 새로 공개된 보드를 확인할 시간을 줍니다. */
  readonly isNewStreet?: boolean;
  /** 무작위 시간 변동과 보드 확인 시간을 포함한 모든 대기 시간 설정을 이 값으로 대체합니다. */
  readonly explicitDelayMs?: number;
  /**
   * 판단 시간 계산에 쓸 난수를 제공합니다. 계산 시 난숫값을 0 이상 1 이하로 제한합니다.
   *
   * @defaultValue `Math.random`
   */
  readonly rng?: () => number;
}

/** 봇이 현재 베팅에 대응하기까지 기다리는 시간을 밀리초 단위로 반환합니다. */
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
