import { describe, expect, it } from "vitest";

import type { Rank, Suit } from "../constants/cards.ts";
import { formatCardCode } from "./format-card-code.ts";

const suits = [
  { suit: "hearts", code: "Ah" },
  { suit: "diamonds", code: "Ad" },
  { suit: "spades", code: "As" },
  { suit: "clubs", code: "Ac" },
] satisfies { suit: Suit; code: string }[];

describe("formatCardCode", () => {
  it("keeps numeric ranks and abbreviates face cards and aces", () => {
    const ranks: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
    const codes = ranks.map((rank) => formatCardCode({ rank, suit: "hearts" }));

    expect(codes).toEqual([
      "2h",
      "3h",
      "4h",
      "5h",
      "6h",
      "7h",
      "8h",
      "9h",
      "10h",
      "Jh",
      "Qh",
      "Kh",
      "Ah",
    ]);
  });

  it.each(suits)("uses the lowercase initial for $suit", ({ suit, code }) => {
    expect(formatCardCode({ rank: 14, suit })).toBe(code);
  });
});
