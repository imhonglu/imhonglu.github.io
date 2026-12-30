// cspell:words preflop
import { describe, expect, it } from "vitest";

import type { Rank, Suit } from "../constants/cards.ts";
import type { HandHint, PreflopShape } from "../types/hand-hint.ts";
import type { HandCategory } from "../types/hand-rank.ts";
import { formatHandSummary } from "./format-hand-summary.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";

const en = getHoldemLabels("en");
const ko = getHoldemLabels("ko");
const hint: HandHint = {
  street: "preflop",
  preflopShape: null,
  currentCategory: null,
  currentRanks: [],
  currentSuit: null,
  highlightCards: [],
  draws: [],
  totalUniqueOuts: 0,
  totalImproveProbability: 0,
  unseenCount: 50,
  remainingSuits: { spades: 12, hearts: 12, diamonds: 13, clubs: 13 },
};

describe("formatHandSummary", () => {
  it.each<[PreflopShape, Rank[], string, string]>([
    ["pocket-pair", [13], "Pocket Pair · K", "포켓 페어 · K"],
    ["suited-connector", [14, 13], "Suited Connector · A·K", "수티드 커넥터 · A·K"],
    ["suited", [12, 8], "Suited · Q·8", "수티드 · Q·8"],
    ["connector", [11, 10], "Connector · J·T", "커넥터 · J·T"],
    ["high-card", [9, 2], "High Cards · 9·2", "하이 카드 · 9·2"],
  ])("formats %s before the flop", (preflopShape, currentRanks, english, korean) => {
    const hand: HandHint = {
      ...hint,
      preflopShape,
      currentRanks,
      currentCategory: preflopShape === "pocket-pair" ? "one-pair" : "high-card",
      currentSuit: preflopShape.startsWith("suited") ? "hearts" : null,
    };

    expect(formatHandSummary(hand, en)).toBe(english);
    expect(formatHandSummary(hand, ko)).toBe(korean);
  });

  describe.each(["flop", "turn", "river"] as const)("on the %s", (street) => {
    it.each<[HandCategory, Rank[], Suit | null, string, string]>([
      ["high-card", [14], null, "High Card · A", "하이 카드 · A"],
      ["one-pair", [13], null, "One Pair · K", "원 페어 · K"],
      ["two-pair", [13, 9], null, "Two Pair · K·9", "투 페어 · K·9"],
      ["three-of-a-kind", [12], null, "Three of a Kind · Q", "트리플 · Q"],
      ["straight", [5], null, "Straight · 5", "스트레이트 · 5"],
      ["flush", [14], "hearts", "Flush · A♥", "플러시 · A♥"],
      ["full-house", [3, 11], null, "Full House · 3·J", "풀 하우스 · 3·J"],
      ["four-of-a-kind", [4], null, "Four of a Kind · 4", "포카드 · 4"],
      ["straight-flush", [10], "clubs", "Straight Flush · T♣", "스트레이트 플러시 · T♣"],
      ["royal-flush", [14], "spades", "Royal Flush · ♠", "로열 플러시 · ♠"],
      ["flush", [12], "diamonds", "Flush · Q♦", "플러시 · Q♦"],
      ["flush", [13], null, "Flush · K", "플러시 · K"],
      ["straight-flush", [5], null, "Straight Flush · 5", "스트레이트 플러시 · 5"],
      ["royal-flush", [14], null, "Royal Flush", "로열 플러시"],
    ])("formats %s %j %s", (currentCategory, currentRanks, currentSuit, english, korean) => {
      const hand = { ...hint, street, currentCategory, currentRanks, currentSuit };

      expect(formatHandSummary(hand, en)).toBe(english);
      expect(formatHandSummary(hand, ko)).toBe(korean);
    });
  });
});
