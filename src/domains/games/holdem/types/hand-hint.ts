// cspell:words preflop
import type { Card, Rank, Suit } from "./card.ts";
import type { HandCategory } from "./hand-rank.ts";

/** Relationship between the viewer's starting cards, including ace-low connectors. */
export type PreflopShape =
  | "pocket-pair"
  | "suited-connector"
  | "suited"
  | "connector"
  | "high-card";

/** Cards of each suit still unseen by the viewer. */
export type RemainingSuitCounts = Readonly<Record<Suit, number>>;

/** Unseen cards grouped by the strongest category they complete. */
export interface HandHintDraw {
  readonly category: HandCategory;
  /** Distinct cards in descending rank order, then fresh-deck suit order. */
  readonly outs: readonly Card[];
  /** Chance of hitting an out on the initial flop, or by the river once the flop is visible. */
  readonly probability: number;
}

/** Hand strength, highlights and draws derived solely from the viewer's visible cards. */
export interface HandHint {
  readonly street: "preflop" | "flop" | "turn" | "river";
  readonly preflopShape: PreflopShape | null;
  readonly currentCategory: HandCategory | null;
  /** Defining ranks in comparison order, with five high for a wheel. */
  readonly currentRanks: readonly Rank[];
  readonly currentSuit: Suit | null;
  /** Cards forming the made hand, excluding kickers and unpaired high cards. */
  readonly highlightCards: readonly Card[];
  /** Disjoint draws in descending category order. */
  readonly draws: readonly HandHintDraw[];
  /** Count of all qualifying outs on the flop or turn, zero otherwise. */
  readonly totalUniqueOuts: number;
  /** Chance of hitting any current flop or turn out by the river, zero otherwise. */
  readonly totalImproveProbability: number;
  readonly unseenCount: number;
  readonly remainingSuits: RemainingSuitCounts;
}
