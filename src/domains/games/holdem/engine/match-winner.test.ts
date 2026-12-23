import { describe, expect, it } from "vitest";

import type { SeatState } from "../types/game.ts";
import { matchWinner } from "./match-winner.ts";

const player: SeatState = {
  id: "A",
  name: "Alice",
  kind: "human",
  stack: 1000,
  streetBet: 0,
  totalBet: 0,
  holeCards: [],
  hasFolded: false,
  isAllIn: false,
  hasActed: false,
  actedAtBet: null,
  isSittingOut: false,
};

describe("matchWinner", () => {
  const busted = { ...player, id: "B", stack: 0 };
  const absent = { ...player, id: "C", isSittingOut: true };

  it("counts a folded player with chips as the last active seat", () => {
    expect(matchWinner([busted, { ...player, hasFolded: true }, absent])).toBe("A");
  });

  it("returns null when multiple seats can play the next hand", () => {
    expect(matchWinner([player, { ...busted, stack: 1 }])).toBeNull();
  });

  it("returns null when no seat can play the next hand", () => {
    expect(matchWinner([busted, absent])).toBeNull();
  });
});
