/** 새 덱의 카드 무늬 순서를 정의합니다. */
export const SUITS = ["spades", "hearts", "diamonds", "clubs"] as const;

/** 표준 카드 덱의 네 가지 무늬를 나타냅니다. */
export type Suit = (typeof SUITS)[number];

/** 각 무늬의 카드 등급을 오름차순으로 나열합니다. */
export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const;

/** 카드의 값을 나타내며 J는 11, Q는 12, K는 13, A는 14로 표기합니다. */
export type Rank = (typeof RANKS)[number];
