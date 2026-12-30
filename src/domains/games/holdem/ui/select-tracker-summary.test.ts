// cspell:words preflop
import { describe, expect, it } from "vitest";

import type { HandHint } from "../types/hand-hint.ts";
import { selectTrackerSummary } from "./select-tracker-summary.ts";

const hint: HandHint = {
  street: "preflop",
  preflopShape: "pocket-pair",
  currentCategory: "one-pair",
  currentRanks: [14],
  currentSuit: null,
  highlightCards: [],
  draws: [
    {
      category: "three-of-a-kind",
      outs: [
        { rank: 14, suit: "hearts" },
        { rank: 14, suit: "clubs" },
      ],
      probability: 0.118,
    },
  ],
  totalUniqueOuts: 0,
  totalImproveProbability: 0,
  unseenCount: 50,
  remainingSuits: { spades: 12, hearts: 13, diamonds: 12, clubs: 13 },
};

describe("selectTrackerSummary", () => {
  it("프리플롭에서는 전체 집계 대신 첫 드로우의 아웃 수와 확률을 반환한다", () => {
    expect(selectTrackerSummary(hint)).toEqual({ outs: 2, probability: 0.118 });
  });

  it("프리플롭에 드로우가 없으면 요약을 생략한다", () => {
    expect(selectTrackerSummary({ ...hint, draws: [] })).toBeNull();
  });

  it.each(["flop", "turn"] as const)("%s에서는 전체 개선 아웃과 확률을 반환한다", (street) => {
    const summary = selectTrackerSummary({
      ...hint,
      street,
      totalUniqueOuts: 9,
      totalImproveProbability: 0.351,
    });

    expect(summary).toEqual({ outs: 9, probability: 0.351 });
  });

  it.each(["flop", "turn"] as const)("%s에서 개선 아웃이 없으면 요약을 생략한다", (street) => {
    expect(selectTrackerSummary({ ...hint, street, draws: [] })).toBeNull();
  });

  it("리버에서는 이전 아웃 정보가 남아 있어도 요약을 생략한다", () => {
    expect(selectTrackerSummary({ ...hint, street: "river", totalUniqueOuts: 2 })).toBeNull();
  });
});
