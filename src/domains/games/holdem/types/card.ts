import type { RANKS, SUITS } from "../constants/holdem.ts";

/** 표준 카드 덱의 네 가지 무늬를 나타냅니다. */
export type Suit = (typeof SUITS)[number];

/** 카드의 값을 나타내며 J는 11, Q는 12, K는 13, A는 14로 표기합니다. */
export type Rank = (typeof RANKS)[number];

/** 카드 한 장을 나타냅니다. */
export interface Card {
  readonly rank: Rank;
  readonly suit: Suit;
}
