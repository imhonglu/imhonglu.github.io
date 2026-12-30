import type { Rank, Suit } from "../constants/cards.ts";

/** 카드 한 장을 나타냅니다. */
export interface Card {
  readonly rank: Rank;
  readonly suit: Suit;
}
