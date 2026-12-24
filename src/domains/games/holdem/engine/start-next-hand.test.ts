import { describe, expect, it } from "vitest";

import type { SeatSetup } from "../types/game.ts";
import { applyAction } from "./apply-action.ts";
import { createMatch } from "./create-match.ts";
import { startNextHand } from "./start-next-hand.ts";

function player(id: string, stack = 1000): SeatSetup {
  return { id, name: id, kind: "human", stack };
}

describe("startNextHand", () => {
  it("skips busted seats when dealing and moving the button", () => {
    const first = createMatch([player("A"), player("B", 0), player("C")]);
    expect(first.seats[1]).toMatchObject({ isSittingOut: true, holeCards: [], totalBet: 0 });
    const next = startNextHand(applyAction(first, { type: "fold" }));
    expect(next).toMatchObject({
      handNumber: 2,
      buttonIndex: 2,
      smallBlindSeatId: "C",
      bigBlindSeatId: "A",
      actingSeatId: "C",
      log: [],
      result: null,
      pot: 30,
    });
    expect(next.deck).toHaveLength(48);
  });

  it("clears prior actions on both blinds and lets the big blind raise after a call", () => {
    const first = createMatch([player("A"), player("B")]);
    const raised = applyAction(first, { type: "raise", amount: 60 }, "A");
    const end = applyAction(raised, { type: "fold" }, "B");

    const next = startNextHand(end);
    expect(next.seats).toMatchObject([
      { id: "A", streetBet: 20, hasActed: false, actedAtBet: null },
      { id: "B", streetBet: 10, hasActed: false, actedAtBet: null },
    ]);
    const called = applyAction(next, { type: "call" }, "B");
    const bigBlindRaise = applyAction(called, { type: "raise", amount: 40 }, "A");
    expect(bigBlindRaise).toMatchObject({ currentBet: 40, actingSeatId: "B", pot: 60 });
  });

  it("rejects an invalid shuffle draw when dealing the next hand", () => {
    const first = createMatch([player("A"), player("B")]);
    const end = applyAction(first, { type: "fold" });

    expect(() => startNextHand(end, () => 1)).toThrow(RangeError);
  });
});
