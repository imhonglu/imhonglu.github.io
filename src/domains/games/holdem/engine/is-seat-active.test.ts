import { describe, expect, it } from "vitest";

import { createMatch } from "./create-match.ts";
import { isSeatActive } from "./is-seat-active.ts";

describe("isSeatActive", () => {
  const { seats } = createMatch([
    { id: "A", name: "A", kind: "human" },
    { id: "B", name: "B", kind: "human" },
  ]);
  const [seat] = seats;
  if (!seat) {
    throw new Error("Expected a seat in the match.");
  }

  it.each([
    [{ stack: 1 }, true],
    [{ stack: 0 }, false],
    [{ isSittingOut: true }, false],
    [{ hasFolded: true }, true],
    [{ isAllIn: true }, true],
  ])("with %o returns %s", (changes, expected) => {
    expect(isSeatActive({ ...seat, ...changes })).toBe(expected);
  });
});
