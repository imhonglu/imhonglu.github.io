// cspell:words preflop
import { describe, expect, it } from "vitest";

import type { GameState, PlayerAction, SeatState } from "../types/game.ts";
import { recordAction } from "./record-action.ts";

const caller: SeatState = {
  id: "A",
  name: "Alice",
  kind: "human",
  stack: 980,
  streetBet: 20,
  totalBet: 20,
  holeCards: [],
  hasFolded: false,
  isAllIn: false,
  hasActed: true,
  actedAtBet: 20,
  isSittingOut: false,
};
const bigBlind: SeatState = { ...caller, id: "B", name: "Bob", hasActed: false, actedAtBet: null };
const preflop: GameState = {
  config: { startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  handNumber: 1,
  buttonIndex: 0,
  smallBlindSeatId: "A",
  bigBlindSeatId: "B",
  street: "preflop",
  deck: [],
  communityCards: [],
  pot: 40,
  currentBet: 20,
  minRaiseIncrement: 20,
  actingSeatId: "B",
  seats: [caller, bigBlind],
  log: [],
  result: null,
  matchWinnerId: null,
};

describe("recordAction", () => {
  it("logs only the action type and the amount for bets and raises", () => {
    const fields = { amount: 50, extra: true };

    const raised = recordAction(preflop, bigBlind, { type: "raise", ...fields }, 30);
    const shoved = recordAction(preflop, bigBlind, { type: "all-in", ...fields }, bigBlind.stack);

    expect(raised.log[0]?.action).toStrictEqual({ type: "raise", amount: 50 });
    expect(shoved.log[0]?.action).toStrictEqual({ type: "all-in" });
  });

  it("logs the added chips and resets only seats that can respond to a full raise", () => {
    const folded = { ...caller, id: "C", hasFolded: true };
    const state = { ...preflop, pot: 60, seats: [caller, bigBlind, folded] };
    const action = { type: "raise", amount: 50 } satisfies PlayerAction;

    const raised = recordAction(state, bigBlind, action, 30);

    expect(raised).toMatchObject({
      actingSeatId: "A",
      currentBet: 50,
      minRaiseIncrement: 30,
      pot: 90,
      seats: [
        { hasActed: false, actedAtBet: null },
        { hasActed: true, actedAtBet: 50, streetBet: 50, totalBet: 50, stack: 950 },
        { hasActed: true, actedAtBet: 20 },
      ],
      log: [{ street: "preflop", actorId: "B", actorName: "Bob", action, chipsDelta: 30 }],
    });
    expect(caller).toMatchObject({ hasActed: true, actedAtBet: 20 });
    expect(state.log).toEqual([]);
  });

  it("reopens betting when an all-in raises by exactly the minimum", () => {
    const short = { ...bigBlind, stack: 20 };
    const raised = recordAction(
      { ...preflop, seats: [caller, short] },
      short,
      { type: "all-in" },
      20,
    );

    expect(raised.seats[0]).toMatchObject({ hasActed: false, actedAtBet: null });
    expect(raised.currentBet).toBe(40);
  });

  it("keeps the previous call on record after a short all-in", () => {
    const short = { ...bigBlind, stack: 19 };
    const raised = recordAction(
      { ...preflop, seats: [caller, short] },
      short,
      { type: "all-in" },
      19,
    );

    expect(raised).toMatchObject({
      actingSeatId: "A",
      currentBet: 39,
      minRaiseIncrement: 20,
      seats: [
        { hasActed: true, actedAtBet: 20 },
        { hasActed: true, actedAtBet: 39, stack: 0, isAllIn: true },
      ],
      result: null,
    });
  });

  it("preserves the original call level as two short all-ins add up to a full raise", () => {
    const small = { ...bigBlind, id: "C", streetBet: 10, totalBet: 10, stack: 20 };
    const big = { ...bigBlind, stack: 20 };
    const state = {
      ...preflop,
      smallBlindSeatId: "C",
      actingSeatId: "C",
      seats: [caller, small, big, { ...caller, id: "D" }],
      pot: 70,
    };

    const first = recordAction(state, small, { type: "all-in" }, 20);
    expect(first.currentBet).toBe(30);
    expect(first.actingSeatId).toBe("B");
    const next = first.seats.find((seat) => seat.id === first.actingSeatId);
    if (!next) {
      throw new Error("Expected the big blind to act after the first all-in.");
    }

    const second = recordAction(first, next, { type: "all-in" }, 20);

    expect(second).toMatchObject({
      actingSeatId: "D",
      currentBet: 40,
      minRaiseIncrement: 20,
      seats: [
        { hasActed: true, actedAtBet: 20 },
        { isAllIn: true, actedAtBet: 30 },
        { isAllIn: true, actedAtBet: 40 },
        { hasActed: true, actedAtBet: 20 },
      ],
    });
  });

  it("records the bet faced on a fold and awards only the matched blinds", () => {
    const small = {
      ...caller,
      stack: 990,
      totalBet: 10,
      streetBet: 10,
      hasActed: false,
      actedAtBet: null,
    };
    const state = { ...preflop, seats: [small, bigBlind], actingSeatId: "A", pot: 30 };

    const end = recordAction(state, small, { type: "fold" }, 0);

    expect(end.seats[0]).toMatchObject({ hasFolded: true, hasActed: true, actedAtBet: 20 });
    expect(end.result).toMatchObject({ reason: "fold", potAwarded: 20, payouts: { B: 20 } });
    expect(end.seats.map(({ stack }) => stack)).toEqual([990, 1010]);
    expect(end.pot).toBe(0);
    expect(end.actingSeatId).toBeNull();
  });
});
