// cspell:words preflop
import type { HandHint } from "../types/hand-hint.ts";

/** 현재 스트리트에서 덱 트래커 요약에 표시할 아웃 수와 확률입니다. */
export interface TrackerSummaryOdds {
  readonly outs: number;
  readonly probability: number;
}

/**
 * 프리플롭은 첫 드로우를, 플롭과 턴은 중복을 뺀 전체 아웃을 기준으로 요약합니다.
 *
 * @returns 요약에 표시할 아웃 수와 확률입니다. 프리플롭에 드로우가 없거나,
 * 플롭이나 턴에서 중복을 뺀 아웃 수가 0이거나, 리버 단계이면 `null`을 반환합니다.
 */
export function selectTrackerSummary(hint: HandHint): TrackerSummaryOdds | null {
  if (hint.street === "preflop") {
    const draw = hint.draws[0];

    return draw ? { outs: draw.outs.length, probability: draw.probability } : null;
  }

  if (hint.street !== "river" && hint.totalUniqueOuts > 0) {
    return { outs: hint.totalUniqueOuts, probability: hint.totalImproveProbability };
  }

  return null;
}
