import type { HandCategory } from "../types/hand-rank.ts";
import { HAND_CATEGORY_SCORE } from "./holdem.ts";

/** A five-card example with the defining cards first, followed by any kickers. */
export interface HoldemHandExample {
  readonly category: HandCategory;
  readonly cards: string;
  readonly coreCount: number;
}

/** Examples for the hand rankings, ordered from strongest to weakest. */
export const HOLDEM_HAND_EXAMPLES: readonly HoldemHandExample[] = [
  { category: "royal-flush", cards: "A♠ K♠ Q♠ J♠ T♠", coreCount: 5 },
  { category: "straight-flush", cards: "9♥ 8♥ 7♥ 6♥ 5♥", coreCount: 5 },
  { category: "four-of-a-kind", cards: "Q♠ Q♥ Q♦ Q♣ 7♠", coreCount: 4 },
  { category: "full-house", cards: "K♠ K♥ K♦ 9♣ 9♠", coreCount: 5 },
  { category: "flush", cards: "A♥ J♥ 8♥ 5♥ 2♥", coreCount: 5 },
  { category: "straight", cards: "T♠ 9♦ 8♣ 7♥ 6♠", coreCount: 5 },
  { category: "three-of-a-kind", cards: "J♠ J♥ J♦ A♣ 4♠", coreCount: 3 },
  { category: "two-pair", cards: "K♠ K♦ 9♥ 9♣ A♠", coreCount: 4 },
  { category: "one-pair", cards: "A♠ A♥ K♦ 8♣ 3♠", coreCount: 2 },
  { category: "high-card", cards: "A♠ K♦ J♣ 7♥ 2♠", coreCount: 0 },
];

/** Ensure that every category recognized by the evaluator has an example. */
function coversAllCategories(
  examples: Partial<Record<HandCategory, HoldemHandExample>>,
): examples is Record<HandCategory, HoldemHandExample> {
  return Object.keys(HAND_CATEGORY_SCORE).every((category) => Object.hasOwn(examples, category));
}

const byCategory = Object.fromEntries(HOLDEM_HAND_EXAMPLES.map((hand) => [hand.category, hand]));
if (!coversAllCategories(byCategory)) {
  throw new Error("Missing Hold'em hand example.");
}

/** The guide example for each hand category. */
export const HOLDEM_HAND_EXAMPLE_BY_CATEGORY: Readonly<Record<HandCategory, HoldemHandExample>> =
  byCategory;
