// cspell:words preflop
import type { Rank, Suit } from "../constants/cards.ts";
import type { Card } from "./card.ts";
import type { HandCategory } from "./hand-rank.ts";

/** 자신이 받은 시작 패 두 장의 관계를 나타내며 A와 2도 커넥터로 봅니다. */
export type PreflopShape =
  | "pocket-pair"
  | "suited-connector"
  | "suited"
  | "connector"
  | "high-card";

/** 자신이 아직 보지 못한 카드 수를 무늬별로 나타냅니다. */
type RemainingSuitCounts = Readonly<Record<Suit, number>>;

/** 아직 보지 못한 카드를 각 카드로 완성할 수 있는 가장 강한 족보별로 묶습니다. */
export interface HandHintDraw {
  readonly category: HandCategory;
  /** 중복을 뺀 카드를 값이 높은 순으로 정렬하고, 값이 같으면 새 덱의 무늬 순서를 따릅니다. */
  readonly outs: readonly Card[];
  /** 플롭 공개 전에는 플롭에서, 공개 후에는 리버까지 아웃이 나올 확률을 나타냅니다. */
  readonly probability: number;
}

/** 자신이 볼 수 있는 카드만으로 판단한 패의 강도와 강조할 카드, 드로우를 나타냅니다. */
export interface HandHint {
  readonly street: "preflop" | "flop" | "turn" | "river";
  readonly preflopShape: PreflopShape | null;
  readonly currentCategory: HandCategory | null;
  /** 족보를 결정하는 카드 값을 비교 순서대로 나열하며 A-2-3-4-5에서는 5를 가장 높은 값으로 봅니다. */
  readonly currentRanks: readonly Rank[];
  readonly currentSuit: Suit | null;
  /** 키커와 짝이 없는 하이 카드를 제외하고 완성한 족보를 구성하는 카드를 나타냅니다. */
  readonly highlightCards: readonly Card[];
  /** 아웃이 서로 겹치지 않는 드로우를 강한 족보부터 나열합니다. */
  readonly draws: readonly HandHintDraw[];
  /** 플롭이나 턴에서 조건을 충족하는 아웃의 총개수를 나타내며 다른 단계에서는 0입니다. */
  readonly totalUniqueOuts: number;
  /** 플롭이나 턴에서 현재 아웃 중 하나라도 리버까지 나올 확률을 나타내며 다른 단계에서는 0입니다. */
  readonly totalImproveProbability: number;
  readonly unseenCount: number;
  readonly remainingSuits: RemainingSuitCounts;
}
