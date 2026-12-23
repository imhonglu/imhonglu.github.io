/** The four suits of a standard deck. */
export type Suit = "spades" | "hearts" | "diamonds" | "clubs";

/** Card value with 11 = J, 12 = Q, 13 = K and 14 = A. */
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

/** A single playing card. */
export interface Card {
  readonly rank: Rank;
  readonly suit: Suit;
}
