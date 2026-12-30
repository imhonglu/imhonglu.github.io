// cspell:words holdem
import type { Rank } from "../constants/cards.ts";
import { HAND_CATEGORY_SCORE } from "../constants/holdem.ts";
import type { Card } from "../types/card.ts";
import type { EvaluatedHand, HandCategory } from "../types/hand-rank.ts";

/** 족보를 평가할 카드 5장의 조합을 나타냅니다. */
type FiveCards = EvaluatedHand["bestCards"];

/** 선택한 카드가 5장이면 타입을 `FiveCards`로 좁힙니다. */
function isComplete(cards: readonly Card[]): cards is FiveCards {
  return cards.length === 5;
}

/** 복사한 카드를 같은 랭크의 카드 수가 많은 순으로 정렬하고, 수가 같으면 높은 랭크를 앞에 둡니다. A-2-3-4-5에서는 에이스를 가장 낮게 봅니다. */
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

  /** 족보 점수 뒤에 15진수 다섯 자리를 붙이고 오른쪽의 남는 자리는 0으로 채웁니다. */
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
 * 카드 5~7장에서 점수가 가장 높은 5장 조합을 선택합니다.
 *
 * @throws `RangeError` - 입력 카드가 5장 미만이거나 7장을 초과하거나
 * 카드가 누락되면 동기적으로 던집니다.
 */
export function evaluateBestHand(cards: readonly Card[]): EvaluatedHand {
  if (cards.length < 5 || cards.length > 7) {
    throw new RangeError("Expected 5 to 7 cards to evaluate a Hold'em hand.");
  }

  const selected: Card[] = [];
  let best: EvaluatedHand | undefined;

  /** 인덱스가 증가하는 순서로 카드를 선택해 각 조합을 한 번씩 탐색합니다. */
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
