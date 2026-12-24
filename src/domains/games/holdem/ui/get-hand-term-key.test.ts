// cspell:words preflop
import { describe, expect, it } from "vitest";

import { HOLDEM_HAND_EXAMPLES } from "../constants/holdem-hand-examples.ts";
import { getHandTermKey } from "./get-hand-term-key.ts";

/** 시작 패의 유형과 현재 족보가 함께 있을 때도 유형을 우선해야 하는 사례입니다. */
const preflopCases = [
  ["pocket-pair", "one-pair", "shape:pocket-pair"],
  ["suited-connector", "high-card", "shape:suited-connector"],
  ["suited", null, "shape:suited"],
  ["connector", "high-card", "shape:connector"],
  ["high-card", "high-card", "shape:high-card"],
] as const;

describe("getHandTermKey", () => {
  it.each(preflopCases)(
    "프리플롭에서 %s 유형의 용어 키를 반환한다",
    (preflopShape, currentCategory, expected) => {
      const key = getHandTermKey({ street: "preflop", preflopShape, currentCategory });

      expect(key).toBe(expected);
    },
  );

  it("프리플롭에서 시작 패의 유형이 없으면 현재 족보를 사용한다", () => {
    const key = getHandTermKey({
      street: "preflop",
      preflopShape: null,
      currentCategory: "one-pair",
    });

    expect(key).toBe("category:one-pair");
  });

  it.each(HOLDEM_HAND_EXAMPLES)("플롭에서 $category 족보의 용어 키를 반환한다", ({ category }) => {
    const key = getHandTermKey({ street: "flop", preflopShape: null, currentCategory: category });

    expect(key).toBe(`category:${category}`);
  });

  it("턴에서는 시작 패의 유형이 남아 있어도 현재 족보를 사용한다", () => {
    const key = getHandTermKey({
      street: "turn",
      preflopShape: "suited",
      currentCategory: "flush",
    });

    expect(key).toBe("category:flush");
  });

  it.each([
    { street: "preflop", preflopShape: null },
    { street: "flop", preflopShape: null },
    { street: "river", preflopShape: "connector" },
  ] as const)("$street 단계에서 조회할 용어가 없으면 null을 반환한다", (hint) => {
    expect(getHandTermKey({ ...hint, currentCategory: null })).toBeNull();
  });
});
