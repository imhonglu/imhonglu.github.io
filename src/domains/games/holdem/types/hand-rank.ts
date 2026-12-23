import type { Card } from "./card.ts";

/** Five-card hand categories from weakest to strongest. */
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

/** The strongest five cards in comparison order, with a wheel's ace last. */
export interface EvaluatedHand {
  readonly category: HandCategory;
  /** Base-15 category digit followed by five zero-padded tiebreaker digits. */
  readonly score: number;
  readonly bestCards: readonly [Card, Card, Card, Card, Card];
  /** Each distinct rank in comparison order, with 1 for a wheel's ace. */
  readonly tiebreakers: readonly number[];
}
