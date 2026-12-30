// cspell:words preflop
import { describe, expect, it } from "vitest";

import type { Rank, Suit } from "../constants/cards.ts";
import type { Card } from "../types/card.ts";
import type { PreflopShape } from "../types/hand-hint.ts";
import { analyzeHandHint } from "./analyze-hand-hint.ts";

const spade = (rank: Rank): Card => ({ rank, suit: "spades" });
const heart = (rank: Rank): Card => ({ rank, suit: "hearts" });
const diamond = (rank: Rank): Card => ({ rank, suit: "diamonds" });
const club = (rank: Rank): Card => ({ rank, suit: "clubs" });

describe("analyzeHandHint", () => {
  const hole = [heart(14), heart(13)];
  const flop = [heart(12), diamond(11), heart(2)];

  it("rejects a missing or folded hand", () => {
    expect(analyzeHandHint(null, flop)).toBeNull();
    expect(analyzeHandHint(hole, flop, { hasFolded: true })).toBeNull();
  });

  it.each([0, 1, 3])("rejects %i hole cards", (count) => {
    expect(analyzeHandHint([spade(3), spade(4), spade(5)].slice(0, count), flop)).toBeNull();
  });

  it.each([1, 2, 6])("rejects %i community cards", (count) => {
    const board = [...flop, spade(4), spade(5), spade(6)];
    expect(analyzeHandHint(hole, board.slice(0, count))).toBeNull();
  });

  it("rejects duplicate cards by value within either input or across them", () => {
    expect(analyzeHandHint([heart(2), heart(2)], [])).toBeNull();
    expect(analyzeHandHint(hole, [...flop, diamond(11)])).toBeNull();
    expect(analyzeHandHint(hole, [...flop, heart(14)])).toBeNull();
  });

  it("highlights a pocket pair and counts flops containing either remaining card", () => {
    const pair = [diamond(7), spade(7)];

    expect(analyzeHandHint(pair, [])).toEqual({
      street: "preflop",
      preflopShape: "pocket-pair",
      currentCategory: "one-pair",
      currentRanks: [7],
      currentSuit: null,
      highlightCards: pair,
      draws: [
        {
          category: "three-of-a-kind",
          outs: [heart(7), club(7)],
          probability: expect.closeTo(2304 / 19600, 12),
        },
      ],
      totalUniqueOuts: 0,
      totalImproveProbability: 0,
      unseenCount: 50,
      remainingSuits: { spades: 12, hearts: 13, diamonds: 12, clubs: 13 },
    });
  });

  it.each<[Card[], PreflopShape, Suit | null, Rank[]]>([
    [[heart(13), heart(14)], "suited-connector", "hearts", [14, 13]],
    [[spade(14), spade(2)], "suited-connector", "spades", [14, 2]],
    [[club(3), club(14)], "suited", "clubs", [14, 3]],
    [[heart(6), diamond(5)], "connector", null, [6, 5]],
    [[spade(2), diamond(14)], "connector", null, [14, 2]],
    [[club(3), heart(8)], "high-card", null, [8, 3]],
  ])("classifies %j as %s", (cards, shape, suit, ranks) => {
    const hint = analyzeHandHint(Object.freeze(cards), [], { hasFolded: false });

    expect(hint).toMatchObject({
      street: "preflop",
      preflopShape: shape,
      currentCategory: null,
      currentRanks: ranks,
      currentSuit: suit,
      highlightCards: [],
      totalUniqueOuts: 0,
      totalImproveProbability: 0,
    });
    expect(hint?.draws).toEqual([
      {
        category: "one-pair",
        outs: ranks
          .flatMap((rank) => [spade(rank), heart(rank), diamond(rank), club(rank)])
          .filter((out) => !cards.some((card) => card.rank === out.rank && card.suit === out.suit)),
        probability: expect.closeTo(6356 / 19600, 12),
      },
    ]);
  });

  it.each([
    [
      flop,
      [
        {
          category: "flush",
          outs: [
            heart(11),
            heart(10),
            heart(9),
            heart(8),
            heart(7),
            heart(6),
            heart(5),
            heart(4),
            heart(3),
          ],
          probability: expect.closeTo(378 / 1081, 12),
        },
      ],
    ],
    [
      [heart(12), heart(11), diamond(2)],
      [
        {
          category: "royal-flush",
          outs: [heart(10)],
          probability: expect.closeTo(46 / 1081, 12),
        },
        {
          category: "flush",
          outs: [heart(9), heart(8), heart(7), heart(6), heart(5), heart(4), heart(3), heart(2)],
          probability: expect.closeTo(340 / 1081, 12),
        },
      ],
    ],
  ])(
    "assigns the ten of hearts to its best category among 18 unique outs on %j",
    (board, flushes) => {
      const hint = analyzeHandHint(hole, board);
      expect.assert(hint);

      expect(hint.draws).toEqual([
        ...flushes,
        {
          category: "straight",
          outs: [spade(10), diamond(10), club(10)],
          probability: expect.closeTo(135 / 1081, 12),
        },
        {
          category: "one-pair",
          outs: [spade(14), diamond(14), club(14), spade(13), diamond(13), club(13)],
          probability: expect.closeTo(261 / 1081, 12),
        },
      ]);
      const outs = hint.draws.flatMap((draw) => draw.outs);
      expect(new Set(outs.map(({ rank, suit }) => `${rank}-${suit}`)).size).toBe(outs.length);
      expect(hint.totalUniqueOuts).toBe(18);
      expect(hint.totalImproveProbability).toBeCloseTo(675 / 1081, 12);
    },
  );

  it("counts only four full house outs from two pair on the turn", () => {
    const hint = analyzeHandHint(
      [spade(9), club(4)],
      [heart(4), diamond(9), spade(2), diamond(13)],
    );

    expect(hint).toMatchObject({
      street: "turn",
      currentCategory: "two-pair",
      currentRanks: [9, 4],
      highlightCards: [spade(9), diamond(9), club(4), heart(4)],
      draws: [
        {
          category: "full-house",
          outs: [heart(9), club(9), spade(4), diamond(4)],
          probability: 4 / 46,
        },
      ],
      totalUniqueOuts: 4,
      totalImproveProbability: 4 / 46,
    });
  });

  it("finds every three for a wheel and ignores board pair outs", () => {
    const hint = analyzeHandHint([spade(14), spade(2)], [diamond(5), club(4), heart(9)]);

    expect(hint?.draws).toMatchObject([
      { category: "straight", outs: [spade(3), heart(3), diamond(3), club(3)] },
      {
        category: "one-pair",
        outs: [heart(14), diamond(14), club(14), heart(2), diamond(2), club(2)],
      },
    ]);
    expect(hint?.totalUniqueOuts).toBe(10);
  });

  it("excludes a board flush even when the river also pairs a hole rank", () => {
    const hint = analyzeHandHint([spade(14), club(13)], [heart(2), heart(4), heart(6), heart(9)]);

    expect(hint?.draws).toEqual([
      {
        category: "one-pair",
        outs: [diamond(14), club(14), spade(13), diamond(13)],
        probability: 4 / 46,
      },
    ]);
  });

  it("excludes board straights and board pairs despite high hole cards", () => {
    const hint = analyzeHandHint(hole, [spade(5), club(6), diamond(7), heart(8)]);

    expect(hint?.draws).toMatchObject([{ category: "one-pair" }]);
    expect(hint?.totalUniqueOuts).toBe(6);
  });

  it("excludes board trips and a second board pair even with a hole kicker", () => {
    const hint = analyzeHandHint(hole, [spade(5), club(5), diamond(7)]);

    expect(hint?.draws).toMatchObject([
      {
        category: "two-pair",
        outs: [spade(14), diamond(14), club(14), spade(13), diamond(13), club(13)],
      },
    ]);
  });

  it("ignores board quads but keeps full houses using either hole card", () => {
    const hint = analyzeHandHint(hole, [spade(5), club(5), diamond(5)]);

    expect(hint?.draws).toMatchObject([{ category: "full-house" }]);
    expect(hint?.totalUniqueOuts).toBe(6);
  });

  it("keeps set and quad outs and full houses made by pairing the board with a set", () => {
    const pair = [heart(8), spade(8)];
    const board = [club(2), diamond(5), spade(13)];

    expect(analyzeHandHint(pair, board)?.draws).toMatchObject([
      { category: "three-of-a-kind", outs: [diamond(8), club(8)] },
    ]);
    const turn = analyzeHandHint(pair, [...board, diamond(8)]);
    expect(turn?.draws).toMatchObject([
      { category: "four-of-a-kind", outs: [club(8)] },
      {
        category: "full-house",
        outs: [
          heart(13),
          diamond(13),
          club(13),
          spade(5),
          heart(5),
          club(5),
          spade(2),
          heart(2),
          diamond(2),
        ],
      },
    ]);
    expect(turn?.totalImproveProbability).toBe(10 / 46);
  });

  it("has no improvement outs for a made royal flush", () => {
    const hint = analyzeHandHint(hole, [heart(12), heart(11), heart(10)]);
    expect(hint).toMatchObject({ draws: [], totalUniqueOuts: 0, totalImproveProbability: 0 });
  });

  it.each([
    ["high-card", [spade(14), heart(9), club(7), diamond(5), heart(2)], [14], null, []],
    [
      "one-pair",
      [spade(4), heart(4), club(14), diamond(9), heart(2)],
      [4],
      null,
      [spade(4), heart(4)],
    ],
    [
      "two-pair",
      [spade(8), heart(8), club(4), diamond(4), heart(14)],
      [8, 4],
      null,
      [spade(8), heart(8), club(4), diamond(4)],
    ],
    [
      "three-of-a-kind",
      [spade(6), heart(6), club(6), diamond(14), heart(2)],
      [6],
      null,
      [spade(6), heart(6), club(6)],
    ],
    [
      "four-of-a-kind",
      [spade(3), heart(3), club(3), diamond(3), heart(14)],
      [3],
      null,
      [spade(3), heart(3), club(3), diamond(3)],
    ],
    [
      "straight",
      [spade(14), spade(2), diamond(5), club(4), heart(3)],
      [5],
      null,
      [diamond(5), club(4), heart(3), spade(2), spade(14)],
    ],
    [
      "flush",
      [club(8), club(13), club(5), club(10), club(4)],
      [13],
      "clubs",
      [club(13), club(10), club(8), club(5), club(4)],
    ],
    [
      "full-house",
      [spade(14), heart(6), club(6), diamond(14), spade(6)],
      [6, 14],
      null,
      [heart(6), club(6), spade(6), spade(14), diamond(14)],
    ],
    [
      "straight-flush",
      [heart(6), heart(5), heart(3), heart(4), heart(2)],
      [6],
      "hearts",
      [heart(6), heart(5), heart(4), heart(3), heart(2)],
    ],
    [
      "royal-flush",
      [diamond(11), diamond(12), diamond(10), diamond(14), diamond(13)],
      [14],
      "diamonds",
      [diamond(14), diamond(13), diamond(12), diamond(11), diamond(10)],
    ],
  ])(
    "shows only the defining cards and ranks for %s",
    (category, cards, ranks, suit, highlights) => {
      const hint = analyzeHandHint(cards.slice(0, 2), cards.slice(2));

      expect(hint).toMatchObject({
        street: "flop",
        preflopShape: null,
        currentCategory: category,
        currentRanks: ranks,
        currentSuit: suit,
        highlightCards: highlights,
      });
    },
  );

  it("highlights the best five even for a board-only river hand and stops drawing", () => {
    const board = [club(2), club(11), club(5), club(13), club(8)];

    expect(analyzeHandHint(hole, board)).toEqual({
      street: "river",
      preflopShape: null,
      currentCategory: "flush",
      currentRanks: [13],
      currentSuit: "clubs",
      highlightCards: [club(13), club(11), club(8), club(5), club(2)],
      draws: [],
      totalUniqueOuts: 0,
      totalImproveProbability: 0,
      unseenCount: 45,
      remainingSuits: { spades: 13, hearts: 11, diamonds: 13, clubs: 8 },
    });
  });

  it.each([
    [[], 50, [13, 11, 13, 13]],
    [flop, 47, [13, 9, 12, 13]],
    [[...flop, spade(4)], 46, [12, 9, 12, 13]],
    [[...flop, spade(4), club(7)], 45, [12, 9, 12, 12]],
  ])("tracks all unseen cards for board %j", (board, count, [spades, hearts, diamonds, clubs]) => {
    const hint = analyzeHandHint(hole, board);
    expect.assert(hint);
    expect(hint.unseenCount).toBe(count);
    expect(hint.remainingSuits).toEqual({ spades, hearts, diamonds, clubs });
    expect(Object.values(hint.remainingSuits).reduce((sum, n) => sum + n, 0)).toBe(
      hint.unseenCount,
    );
  });
});
