// cspell:words preflop
import { describe, expect, it } from "vitest";

import type { GameState, SeatState } from "../types/game.ts";
import { getLegalActions } from "./get-legal-actions.ts";

const small: SeatState = {
  id: "A",
  name: "Alice",
  kind: "human",
  stack: 990,
  streetBet: 10,
  totalBet: 10,
  holeCards: [],
  hasFolded: false,
  isAllIn: false,
  isSittingOut: false,
  hasActed: false,
};
const big: SeatState = { ...small, id: "B", name: "Bob", stack: 980, streetBet: 20, totalBet: 20 };
const state: GameState = {
  config: { startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  handNumber: 1,
  buttonIndex: 0,
  smallBlindSeatId: "A",
  bigBlindSeatId: "B",
  street: "preflop",
  deck: [],
  communityCards: [],
  pot: 30,
  currentBet: 20,
  minRaiseIncrement: 20,
  actingSeatId: "A",
  seats: [small, big],
  log: [],
  result: null,
  matchWinnerId: null,
};
const noActions = {
  canCheck: false,
  canFold: false,
  callAmount: 0,
  canBet: false,
  canRaise: false,
  minBetTo: 0,
  maxBetTo: 0,
  canAllIn: false,
};

describe("getLegalActions", () => {
  it("rejects an out-of-turn seat and an absent or unknown actor", () => {
    expect(getLegalActions(state, "B")).toEqual(noActions);
    expect(getLegalActions({ ...state, actingSeatId: null })).toEqual(noActions);
    expect(getLegalActions({ ...state, actingSeatId: "C" })).toEqual(noActions);
  });

  it("blocks a stale turn after settlement", () => {
    const actions = getLegalActions({
      ...state,
      result: {
        reason: "fold",
        winners: ["A"],
        potAwarded: 20,
        payouts: { A: 20 },
        potBreakdown: [],
        showdowns: [],
      },
    });

    expect(actions).toEqual(noActions);
  });

  it.each(["hasFolded", "isAllIn", "isSittingOut"])("blocks a seat with %s", (flag) => {
    expect(getLegalActions({ ...state, seats: [{ ...small, [flag]: true }, big] })).toEqual(
      noActions,
    );
  });

  it("credits the small blind toward a preflop call and raise", () => {
    expect(getLegalActions(state)).toEqual({
      canCheck: false,
      canFold: true,
      callAmount: 10,
      canBet: false,
      canRaise: true,
      minBetTo: 40,
      maxBetTo: 1000,
      canAllIn: true,
    });
  });

  it("lets the big blind check or raise after a call", () => {
    const actions = getLegalActions(
      {
        ...state,
        actingSeatId: "B",
        seats: [{ ...small, stack: 980, streetBet: 20, totalBet: 20 }, big],
        pot: 40,
      },
      "B",
    );

    expect(actions).toEqual({
      canCheck: true,
      canFold: false,
      callAmount: 0,
      canBet: false,
      canRaise: true,
      minBetTo: 40,
      maxBetTo: 1000,
      canAllIn: true,
    });
  });

  it("uses the last full raise increment for the next minimum", () => {
    const actions = getLegalActions({ ...state, currentBet: 75, minRaiseIncrement: 55 });
    expect(actions).toMatchObject({ callAmount: 65, canRaise: true, minBetTo: 130 });
  });

  it.each([
    [100, 20],
    [9, 9],
  ])("allows a check or opening bet with %i chips", (stack, minimum) => {
    const actions = getLegalActions({
      ...state,
      street: "flop",
      currentBet: 0,
      seats: [
        { ...small, streetBet: 0, stack },
        { ...big, streetBet: 0 },
      ],
    });

    expect(actions).toEqual({
      canCheck: true,
      canFold: false,
      callAmount: 0,
      canBet: true,
      canRaise: false,
      minBetTo: minimum,
      maxBetTo: stack,
      canAllIn: true,
    });
  });

  it("allows a short all-in raise one chip above the call", () => {
    const actions = getLegalActions({ ...state, seats: [{ ...small, stack: 11 }, big] });
    expect(actions).toMatchObject({
      canRaise: true,
      canAllIn: true,
      callAmount: 10,
      minBetTo: 21,
      maxBetTo: 21,
    });
  });

  it.each([7, 10])("caps the call at %i chips and disables raising", (stack) => {
    const actions = getLegalActions({ ...state, seats: [{ ...small, stack }, big] });
    expect(actions).toMatchObject({
      callAmount: stack,
      canCheck: false,
      canFold: true,
      canAllIn: true,
      canRaise: false,
      minBetTo: 0,
    });
  });

  it("disables raising and raising all-in after a non-reopening short all-in", () => {
    const actions = getLegalActions({
      ...state,
      currentBet: 75,
      minRaiseIncrement: 40,
      seats: [{ ...small, stack: 940, streetBet: 60, totalBet: 60, hasActed: true }, big],
    });
    expect(actions).toMatchObject({
      canFold: true,
      canCheck: false,
      callAmount: 15,
      canRaise: false,
      canAllIn: false,
      minBetTo: 0,
    });
  });
});
