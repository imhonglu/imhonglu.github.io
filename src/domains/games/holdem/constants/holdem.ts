import type { Rank, Suit } from "../types/card.ts";
import type { MatchConfig } from "../types/game.ts";
import type { HandCategory } from "../types/hand-rank.ts";

/** 새 덱의 카드 무늬 순서를 정의합니다. */
export const SUITS: readonly Suit[] = ["spades", "hearts", "diamonds", "clubs"];

/** 각 무늬의 카드 등급을 오름차순으로 나열합니다. */
export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

/** 족보별로 15진수 핸드 점수의 최상위 자릿값을 정의합니다. */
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

/** 경기에 필요한 최소 좌석 수를 정의합니다. */
export const MIN_SEATS = 2;

/** 테이블의 최대 좌석 수를 정의합니다. */
export const MAX_SEATS = 6;

/** 일반 경기의 시작 칩 수와 블라인드 금액을 정의합니다. */
export const DEFAULT_MATCH_CONFIG: MatchConfig = {
  startingStack: 1000,
  smallBlind: 10,
  bigBlind: 20,
};
