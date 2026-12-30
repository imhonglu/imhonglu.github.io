// cspell:words preflop
import { describe, expect, it } from "vitest";

import { classifyHandTier } from "./classify-hand-tier.ts";

describe("classifyHandTier", () => {
  it.each([
    ["royal-flush", 3, 5],
    ["straight-flush", 3, 5],
    ["four-of-a-kind", 3, 5],
    ["full-house", 3, 5],
    ["flush", 2, 4],
    ["straight", 2, 4],
    ["three-of-a-kind", 2, 4],
    ["two-pair", 1, 3],
    ["one-pair", 1, 2],
    ["high-card", 0, 1],
  ] as const)("rates %s after the flop", (currentCategory, tier, pips) => {
    expect(classifyHandTier({ street: "flop", currentCategory, preflopShape: null })).toEqual({
      tier,
      pips,
    });
  });

  it.each([
    ["pocket-pair", 1, 2],
    ["suited-connector", 1, 2],
    ["suited", 1, 2],
    ["connector", 0, 1],
    ["high-card", 0, 1],
  ] as const)("rates %s before the flop", (preflopShape, tier, pips) => {
    for (const currentCategory of ["high-card", null] as const) {
      expect(classifyHandTier({ street: "preflop", currentCategory, preflopShape })).toEqual({
        tier,
        pips,
      });
    }
  });

  it("ignores the starting shape after the flop", () => {
    expect(
      classifyHandTier({ street: "turn", currentCategory: "high-card", preflopShape: "suited" }),
    ).toEqual({ tier: 0, pips: 1 });
  });
});
