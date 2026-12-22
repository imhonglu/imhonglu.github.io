import { describe, expect, it } from "vitest";

import type { Card, Rank, Suit } from "../types/card.ts";
import type { HandCategory } from "../types/hand-rank.ts";
import { createDeck } from "./create-deck.ts";
import { evaluateBestHand } from "./evaluate-best-hand.ts";

/** Builds cards of one suit in the supplied rank order. */
function suited(suit: Suit, ...ranks: Rank[]): Card[] {
  return ranks.map((rank) => ({ rank, suit }));
}

describe("evaluateBestHand", () => {
  it("ranks all ten categories from high card through royal flush", () => {
    const hands = [
      evaluateBestHand([...suited("spades", 14, 13, 12, 11), ...suited("clubs", 9)]),
      evaluateBestHand([...suited("spades", 2, 3, 4, 6), ...suited("clubs", 2)]),
      evaluateBestHand([...suited("spades", 2, 3, 4), ...suited("clubs", 2, 3)]),
      evaluateBestHand([
        ...suited("spades", 2, 3, 4),
        ...suited("clubs", 2),
        ...suited("hearts", 2),
      ]),
      evaluateBestHand([...suited("spades", 2, 3, 4, 5), ...suited("clubs", 6)]),
      evaluateBestHand(suited("clubs", 2, 4, 6, 8, 10)),
      evaluateBestHand([
        ...suited("spades", 2, 3),
        ...suited("clubs", 2, 3),
        ...suited("hearts", 2),
      ]),
      evaluateBestHand([
        ...suited("spades", 2, 3),
        ...suited("clubs", 2),
        ...suited("hearts", 2),
        ...suited("diamonds", 2),
      ]),
      evaluateBestHand(suited("clubs", 9, 10, 11, 12, 13)),
      evaluateBestHand(suited("clubs", 10, 11, 12, 13, 14)),
    ];

    expect(hands.map(({ category }) => category)).toEqual([
      "high-card",
      "one-pair",
      "two-pair",
      "three-of-a-kind",
      "straight",
      "flush",
      "full-house",
      "four-of-a-kind",
      "straight-flush",
      "royal-flush",
    ]);

    for (const [index, hand] of hands.entries()) {
      for (const weaker of hands.slice(0, index)) {
        expect(hand.score).toBeGreaterThan(weaker.score);
        expect(weaker.score).toBeLessThan(hand.score);
      }
    }
  });

  it("ranks a wheel below a six-high straight and places the ace last", () => {
    const shared = suited("hearts", 2, 3, 4, 5);
    const wheel = evaluateBestHand([...shared, ...suited("clubs", 14)]);
    const sixHigh = evaluateBestHand([...shared, ...suited("clubs", 6)]);

    expect(wheel.category).toBe("straight");
    expect(wheel.tiebreakers).toEqual([5, 4, 3, 2, 1]);
    expect(wheel.bestCards.map(({ rank }) => rank)).toEqual([5, 4, 3, 2, 14]);
    expect(wheel.score).toBeLessThan(sixHigh.score);
  });

  it.each([6, 7])("selects the five highest cards from %i suited cards", (count) => {
    const cards = suited("diamonds", 2, 10, 7, 14, 9, 13, 4).slice(0, count);
    const flush = evaluateBestHand(cards);

    expect(flush.category).toBe("flush");
    expect(flush.bestCards).toEqual(suited("diamonds", 14, 13, 10, 9, 7));
  });

  it("uses the higher triple for aces full of kings", () => {
    const hand = evaluateBestHand([
      ...suited("hearts", 13, 14),
      ...suited("diamonds", 13, 14),
      ...suited("clubs", 13, 14),
    ]);

    expect(hand.category).toBe("full-house");
    expect(hand.bestCards.map(({ rank }) => rank)).toEqual([14, 14, 14, 13, 13]);
  });

  it("breaks a two-pair tie with the highest remaining kicker", () => {
    const board = [...suited("clubs", 10, 8, 2), ...suited("hearts", 10, 8)];
    const ace = evaluateBestHand([...board, ...suited("spades", 14, 3)]);
    const king = evaluateBestHand([...board, ...suited("diamonds", 13, 12)]);

    expect(ace.tiebreakers).toEqual([10, 8, 14]);
    expect(ace.score).toBeGreaterThan(king.score);
  });

  it("uses the third kicker when a pair and the first two kickers tie", () => {
    const board = [...suited("clubs", 8, 14, 2), ...suited("hearts", 8, 13)];
    const queen = evaluateBestHand([...board, ...suited("spades", 12, 3)]);
    const jack = evaluateBestHand([...board, ...suited("diamonds", 11, 10)]);

    expect(queen.tiebreakers).toEqual([8, 14, 13, 12]);
    expect(queen.score).toBeGreaterThan(jack.score);
  });

  it("ties exactly when only suits and discarded cards differ", () => {
    const first = evaluateBestHand(suited("clubs", 14, 12, 9, 7, 6, 3, 2));
    const second = evaluateBestHand(suited("hearts", 14, 12, 9, 7, 6, 5, 4));

    expect(first.score).toBe(second.score);
  });

  it("rejects fewer than five cards", () => {
    expect(() => evaluateBestHand(suited("hearts", 2, 3, 4, 5))).toThrow(RangeError);
  });

  it("rejects more than seven cards", () => {
    expect(() => evaluateBestHand(suited("hearts", 2, 3, 4, 5, 6, 7, 8, 9))).toThrow(RangeError);
  });

  // Allow time for exhaustive enumeration on CI. https://vitest.dev/api/test.html#timeout
  it("matches category counts for all 2,598,960 five-card hands", { timeout: 30_000 }, () => {
    const counts: Partial<Record<HandCategory, number>> = {};

    /** Each card can only be followed by cards later in the deck. */
    function countHands(hand: Card[], remaining: Card[]): void {
      for (const [index, card] of remaining.entries()) {
        const next = [...hand, card];

        if (next.length === 5) {
          const { category } = evaluateBestHand(next);
          counts[category] = (counts[category] ?? 0) + 1;
        } else {
          countHands(next, remaining.slice(index + 1));
        }
      }
    }

    countHands([], createDeck());

    expect(counts).toEqual({
      "high-card": 1_302_540,
      "one-pair": 1_098_240,
      "two-pair": 123_552,
      "three-of-a-kind": 54_912,
      straight: 10_200,
      flush: 5_108,
      "full-house": 3_744,
      "four-of-a-kind": 624,
      "straight-flush": 36,
      "royal-flush": 4,
    });
  });
});
