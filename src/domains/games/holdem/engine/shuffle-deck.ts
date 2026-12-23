import type { Card } from "../types/card.ts";

/**
 * Returns a Fisher-Yates shuffle of a copy of the cards.
 *
 * @param rng - Supplies values in [0, 1) and defaults to Math.random.
 *
 * @throws `RangeError` - Synchronously throws if a draw falls outside `[0, 1)`.
 */
export function shuffleDeck(cards: readonly Card[], rng: () => number = Math.random): Card[] {
  const shuffled = [...cards];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const current = shuffled[i];
    const picked = shuffled[j];

    if (current === undefined || picked === undefined || j > i) {
      throw new RangeError("Expected a random value in [0, 1).");
    }

    shuffled[i] = picked;
    shuffled[j] = current;
  }

  return shuffled;
}
