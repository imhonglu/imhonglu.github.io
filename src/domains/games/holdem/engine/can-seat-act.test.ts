import { describe, expect, it } from "vitest";

import { canSeatAct } from "./can-seat-act.ts";
import { createMatch } from "./create-match.ts";

describe("canSeatAct", () => {
  const { seats } = createMatch([
    { id: "A", name: "A", kind: "human" },
    { id: "B", name: "B", kind: "human" },
  ]);
  const [seat] = seats;
  if (!seat) {
    throw new Error("Expected a seat in the match.");
  }

  it.each([
    [{}, true],
    [{ stack: 0 }, true],
    [{ isSittingOut: true }, false],
    [{ hasFolded: true }, false],
    [{ isAllIn: true }, false],
  ])("with %o returns %s", (changes, expected) => {
    expect(canSeatAct({ ...seat, ...changes })).toBe(expected);
  });
});
