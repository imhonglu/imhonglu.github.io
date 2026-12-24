// cspell:words holdem preflop
import { HAND_CATEGORY_SCORE } from "../constants/holdem.ts";
import type { Card } from "../types/card.ts";
import type { HandHint, HandHintDraw, PreflopShape } from "../types/hand-hint.ts";
import type { HandCategory } from "../types/hand-rank.ts";
import { createDeck } from "./create-deck.ts";
import { evaluateBestHand } from "./evaluate-best-hand.ts";

/** 같은 랭크의 카드로 만든 족보에서 키커 앞에 오는 카드 수를 나타냅니다. */
const groupSizes: Partial<Record<HandCategory, number>> = {
  "one-pair": 2,
  "two-pair": 4,
  "three-of-a-kind": 3,
  "four-of-a-kind": 4,
};

/** 에이스가 킹과 2에 모두 이어지는 것으로 보고 시작 패를 분류합니다. */
function preflopShape(first: Card, second: Card): PreflopShape {
  const gap = Math.abs(first.rank - second.rank);

  if (gap === 0) {
    return "pocket-pair";
  }

  const isConnected = gap === 1 || gap === 12;

  if (first.suit === second.suit) {
    return isConnected ? "suited-connector" : "suited";
  }

  return isConnected ? "connector" : "high-card";
}

/** 뽑은 카드를 덱에 돌려놓지 않을 때 정해진 아웃 중 하나 이상이 나올 확률을 계산합니다. */
function hitProbability(street: HandHint["street"], count: number): number {
  switch (street) {
    case "preflop":
      return 1 - ((50 - count) * (49 - count) * (48 - count)) / (50 * 49 * 48);
    case "flop":
      return 1 - ((47 - count) / 47) * ((46 - count) / 46);
    case "turn":
      return count / 46;
    case "river":
      return 0;
  }
}

/** 홀 카드가 족보 향상에 기여할 때만 각 아웃을 가장 높은 족보 하나로 분류합니다. */
function collectDraws(
  street: "flop" | "turn",
  holeCards: readonly Card[],
  known: readonly Card[],
  unseen: readonly Card[],
  current: HandCategory,
): HandHintDraw[] {
  const groups = new Map<HandCategory, Card[]>();

  for (const card of unseen) {
    const { category, bestCards } = evaluateBestHand([...known, card]);

    if (HAND_CATEGORY_SCORE[category] <= HAND_CATEGORY_SCORE[current]) {
      continue;
    }

    const hasHoleContribution =
      groupSizes[category] !== undefined
        ? holeCards.some((hole) => hole.rank === card.rank)
        : holeCards.some((hole) => bestCards.includes(hole));

    if (hasHoleContribution) {
      const outs = groups.get(category) ?? [];
      outs.push(card);
      groups.set(category, outs);
    }
  }

  return [...groups]
    .sort(([a], [b]) => HAND_CATEGORY_SCORE[b] - HAND_CATEGORY_SCORE[a])
    .map(([category, outs]) => ({
      category,
      outs,
      probability: hitProbability(street, outs.length),
    }));
}

/**
 * 플레이어의 홀 카드와 공개된 커뮤니티 카드로 핸드 힌트를 계산합니다.
 *
 * @returns 핸드 힌트를 반환합니다. 플레이어가 폴드했거나 카드 수가 맞지 않거나 카드가 중복되면 `null`을 반환합니다.
 */
export function analyzeHandHint(
  holeCards: readonly Card[] | null,
  communityCards: readonly Card[],
  options?: { readonly hasFolded?: boolean },
): HandHint | null {
  if (options?.hasFolded === true || holeCards === null || holeCards.length !== 2) {
    return null;
  }

  const count = communityCards.length;

  if (count !== 0 && count !== 3 && count !== 4 && count !== 5) {
    return null;
  }

  const known = [...holeCards, ...communityCards];
  const unseen = createDeck().filter(
    (card) => !known.some(({ rank, suit }) => card.rank === rank && card.suit === suit),
  );

  // 보이는 카드 한 장마다 덱에서 서로 다른 카드가 정확히 한 장씩 빠져야 합니다.
  if (unseen.length !== 52 - known.length) {
    return null;
  }

  const remainingSuits = { spades: 0, hearts: 0, diamonds: 0, clubs: 0 };

  for (const card of unseen) {
    remainingSuits[card.suit]++;
  }

  // 안정 정렬을 사용해 같은 랭크의 카드는 덱의 무늬 순서를 유지합니다.
  unseen.sort((a, b) => b.rank - a.rank);

  if (count === 0) {
    const [high, low] = holeCards.toSorted((a, b) => b.rank - a.rank);
    const shape = preflopShape(high, low);
    const isPair = shape === "pocket-pair";
    const outs = unseen.filter(({ rank }) => rank === high.rank || rank === low.rank);

    return {
      street: "preflop",
      preflopShape: shape,
      currentCategory: isPair ? "one-pair" : null,
      currentRanks: isPair ? [high.rank] : [high.rank, low.rank],
      currentSuit: high.suit === low.suit ? high.suit : null,
      highlightCards: isPair ? holeCards : [],
      draws: [
        {
          category: isPair ? "three-of-a-kind" : "one-pair",
          outs,
          probability: hitProbability("preflop", outs.length),
        },
      ],
      totalUniqueOuts: 0,
      totalImproveProbability: 0,
      unseenCount: unseen.length,
      remainingSuits,
    };
  }

  const street = count === 3 ? "flop" : count === 4 ? "turn" : "river";
  const { category, bestCards } = evaluateBestHand(known);
  const isFlush =
    category === "flush" || category === "straight-flush" || category === "royal-flush";
  const hasTwoGroups = category === "two-pair" || category === "full-house";
  const draws = street === "river" ? [] : collectDraws(street, holeCards, known, unseen, category);
  const totalUniqueOuts = draws.reduce((sum, draw) => sum + draw.outs.length, 0);

  return {
    street,
    preflopShape: null,
    currentCategory: category,
    currentRanks: hasTwoGroups ? [bestCards[0].rank, bestCards[3].rank] : [bestCards[0].rank],
    currentSuit: isFlush ? bestCards[0].suit : null,
    highlightCards: category === "high-card" ? [] : bestCards.slice(0, groupSizes[category] ?? 5),
    draws,
    totalUniqueOuts,
    totalImproveProbability: hitProbability(street, totalUniqueOuts),
    unseenCount: unseen.length,
    remainingSuits,
  };
}
