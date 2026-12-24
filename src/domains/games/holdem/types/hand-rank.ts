import type { Card } from "./card.ts";

/** 카드 다섯 장으로 만드는 족보를 약한 순서대로 나열합니다. */
export type HandCategory =
  | "high-card"
  | "one-pair"
  | "two-pair"
  | "three-of-a-kind"
  | "straight"
  | "flush"
  | "full-house"
  | "four-of-a-kind"
  | "straight-flush"
  | "royal-flush";

/** 가장 강한 패를 이루는 다섯 장을 비교 순서대로 나열하며 A-2-3-4-5에서는 A를 마지막에 둡니다. */
export interface EvaluatedHand {
  readonly category: HandCategory;
  /** 15진수로 첫 자리에 족보를, 다음 다섯 자리에 동점 판정 값을 넣고 남는 자리는 0으로 채웁니다. */
  readonly score: number;
  readonly bestCards: readonly [Card, Card, Card, Card, Card];
  /** 중복을 뺀 카드 값을 비교 순서대로 나열하며 A-2-3-4-5에서는 A를 1로 봅니다. */
  readonly tiebreakers: readonly number[];
}
