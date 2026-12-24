import { describe, expect, it } from "vitest";

import type { SeatSetup } from "../types/game.ts";
import { applyAction } from "./apply-action.ts";
import { createMatch } from "./create-match.ts";
import { forfeitSeat } from "./forfeit-seat.ts";

const alice: SeatSetup = { id: "A", name: "Alice", kind: "human" };
const bob: SeatSetup = { id: "B", name: "Bob", kind: "human" };
const carol: SeatSetup = { id: "C", name: "Carol", kind: "human" };

describe("forfeitSeat", () => {
  it("folds the acting seat without committing chips and passes the turn", () => {
    const state = createMatch([alice, bob, carol]);
    const next = forfeitSeat(state, "A");

    expect(next).toMatchObject({
      actingSeatId: "B",
      pot: state.pot,
      log: [{ actorId: "A", action: { type: "fold" }, chipsDelta: 0 }],
    });
    expect(next.seats[0]).toMatchObject({ hasFolded: true, isSittingOut: true });
    expect(state.seats[0]).toMatchObject({ hasFolded: false, isSittingOut: false });
  });

  it("folds an out-of-turn seat while keeping the current decision pending", () => {
    const state = createMatch([alice, bob, carol]);
    const next = forfeitSeat(state, "B");

    expect(next.actingSeatId).toBe("A");
    expect(next.seats[1]).toMatchObject({ hasFolded: true, isSittingOut: true });
    expect(next.log).toMatchObject([{ actorId: "B", action: { type: "fold" }, chipsDelta: 0 }]);
  });

  it("sits out a folded player without recording another fold", () => {
    const folded = applyAction(createMatch([alice, bob, carol]), { type: "fold" });
    const next = forfeitSeat(folded, "A");

    expect(next.seats[0]).toMatchObject({ hasFolded: true, isSittingOut: true });
    expect(next.log).toEqual(folded.log);
    expect(next.actingSeatId).toBe("B");
  });

  it("refunds the uncalled raise when the last opponent leaves", () => {
    const called = applyAction(createMatch([alice, bob]), { type: "call" }, "A");
    const raised = applyAction(called, { type: "raise", amount: 80 }, "B");
    const end = forfeitSeat(raised, "A");

    expect(end).toMatchObject({
      actingSeatId: null,
      matchWinnerId: "B",
      pot: 0,
      result: { reason: "fold", potAwarded: 40, payouts: { B: 40 } },
    });
    expect(end.seats.map((seat) => seat.stack)).toEqual([980, 1020]);
  });

  it("updates the match winner after settlement without changing the hand result", () => {
    const settled = applyAction(createMatch([alice, bob]), { type: "fold" });
    const next = forfeitSeat(settled, "A");

    expect(next.seats[0]?.isSittingOut).toBe(true);
    expect(next.matchWinnerId).toBe("B");
    expect(next.result).toEqual(settled.result);
    expect(next.log).toEqual(settled.log);
  });

  it("clears the winner when the last active player leaves before a hand starts", () => {
    const state = createMatch([alice, { ...bob, stack: 0 }]);
    const next = forfeitSeat(state, "A");

    expect(state.matchWinnerId).toBe("A");
    expect(next).toMatchObject({ matchWinnerId: null, result: null, log: [] });
    expect(next.seats[0]?.isSittingOut).toBe(true);
  });

  it("returns the original state for an unknown seat", () => {
    const state = createMatch([alice, bob]);
    expect(forfeitSeat(state, "C")).toBe(state);
  });
});
