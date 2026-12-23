import type { Rank, Suit } from "../types/card.ts";
import type { MatchConfig } from "../types/game.ts";
import type { HandCategory } from "../types/hand-rank.ts";

/** Suit order in a fresh deck. */
export const SUITS: readonly Suit[] = ["spades", "hearts", "diamonds", "clubs"];

/** Ranks in ascending order within each suit. */
export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

/** Leading base-15 digit of each hand score. */
export const HAND_CATEGORY_SCORE: Readonly<Record<HandCategory, number>> = {
  "high-card": 0,
  "one-pair": 1,
  "two-pair": 2,
  "three-of-a-kind": 3,
  straight: 4,
  flush: 5,
  "full-house": 6,
  "four-of-a-kind": 7,
  "straight-flush": 8,
  "royal-flush": 9,
};

/** Minimum number of seats for a match. */
export const MIN_SEATS = 2;

/** Maximum number of seats at the table. */
export const MAX_SEATS = 6;

/** Starting chips and blinds for a standard match. */
export const DEFAULT_MATCH_CONFIG: MatchConfig = {
  startingStack: 1000,
  smallBlind: 10,
  bigBlind: 20,
};
