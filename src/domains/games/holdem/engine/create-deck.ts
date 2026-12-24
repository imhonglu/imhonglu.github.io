// cspell:words holdem
import { RANKS, SUITS } from "../constants/holdem.ts";
import type { Card } from "../types/card.ts";

/** 서로 다른 카드 52장을 무늬와 랭크 순으로 정렬한 덱을 새로 만듭니다. */
export function createDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));
}
