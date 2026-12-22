// cspell:words holdem
import { HAND_CATEGORY_SCORE } from "../constants/holdem.ts";
import type { Card, Rank } from "../types/card.ts";
import type { EvaluatedHand, HandCategory } from "../types/hand-rank.ts";

/** A complete candidate for evaluation. */
type FiveCards = EvaluatedHand["bestCards"];

/** Narrows the current selection to a complete five-card hand. */
function isComplete(cards: readonly Card[]): cards is FiveCards {
  return cards.length === 5;
}

/** Orders a private copy by group size, then rank, with a low ace for wheels. */
function evaluateFive(selection: FiveCards): EvaluatedHand {
  const cards: [...FiveCards] = [...selection];
  const counts = new Map<Rank, number>();

  for (const { rank } of cards) {
    counts.set(rank, (counts.get(rank) ?? 0) + 1);
  }

  cards.sort((a, b) => (counts.get(b.rank) ?? 0) - (counts.get(a.rank) ?? 0) || b.rank - a.rank);

  const [first, second, third, fourth, fifth] = cards;
  const isWheel = counts.size === 5 && first.rank === 14 && second.rank === 5;
  const isStraight = counts.size === 5 && (isWheel || first.rank - fifth.rank === 4);
  const isFlush = cards.every((card) => card.suit === first.suit);
  const bestCards: FiveCards = isWheel ? [second, third, fourth, fifth, first] : cards;
  const tiebreakers = isWheel ? [5, 4, 3, 2, 1] : [...new Set(cards.map((card) => card.rank))];

  /** Appends five base-15 digits to the category, padding unused places on the right. */
  function result(category: HandCategory): EvaluatedHand {
    let score = HAND_CATEGORY_SCORE[category];

    for (let i = 0; i < 5; i++) {
      score = score * 15 + (tiebreakers[i] ?? 0);
    }

    return { category, score, bestCards, tiebreakers };
  }

  if (isStraight && isFlush) {
    return result(bestCards[0].rank === 14 ? "royal-flush" : "straight-flush");
  }

  const largestGroup = counts.get(first.rank);

  if (largestGroup === 4) {
    return result("four-of-a-kind");
  }

  if (largestGroup === 3 && counts.size === 2) {
    return result("full-house");
  }

  if (isFlush) {
    return result("flush");
  }

  if (isStraight) {
    return result("straight");
  }

  if (largestGroup === 3) {
    return result("three-of-a-kind");
  }

  if (largestGroup === 2) {
    return result(counts.size === 3 ? "two-pair" : "one-pair");
  }

  return result("high-card");
}

/**
 * Selects the highest-scoring five-card combination from five to seven cards.
 *
 * @throws `RangeError` - Synchronously throws if the input has fewer than five or more than
 * seven cards, or if a card is missing.
 */
export function evaluateBestHand(cards: readonly Card[]): EvaluatedHand {
  if (cards.length < 5 || cards.length > 7) {
    throw new RangeError("Expected 5 to 7 cards to evaluate a Hold'em hand.");
  }

  const selected: Card[] = [];
  let best: EvaluatedHand | undefined;

  /** Visits each combination once by selecting cards in increasing index order. */
  function visit(start: number): void {
    if (isComplete(selected)) {
      const hand = evaluateFive(selected);

      if (best === undefined || hand.score > best.score) {
        best = hand;
      }

      return;
    }

    const needed = 5 - selected.length;

    for (let i = start; i <= cards.length - needed; i++) {
      const card = cards[i];

      if (card === undefined) {
        throw new RangeError("Missing card in hand.");
      }

      selected.push(card);
      visit(i + 1);
      selected.pop();
    }
  }

  visit(0);

  if (best === undefined) {
    throw new RangeError("No five-card combination found.");
  }

  return best;
}
