import type { Card } from "../types/card.ts";

/** Identifies a card across projections using its rank and lowercase suit initial. */
export function formatCardCode({ rank, suit }: Card): string {
  const label = ["J", "Q", "K", "A"][rank - 11] ?? String(rank);
  return label + suit.charAt(0);
}
