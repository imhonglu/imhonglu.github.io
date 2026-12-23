// cspell:words holdem
import { RANKS, SUITS } from "../constants/holdem.ts";
import type { Card } from "../types/card.ts";

/** Creates a fresh, ordered deck of 52 distinct cards. */
export function createDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));
}
