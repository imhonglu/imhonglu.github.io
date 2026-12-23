// cspell:words preflop
import { describe, expect, it } from "vitest";

import type { GameState, PlayerAction, SeatState } from "../types/game.ts";
import {
  advanceHand,
  canSeatAct,
  clockwiseSeats,
  isSeatActive,
  recordAction,
} from "./hand-progression.ts";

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
  isSittingOut: false,
};
const bigBlind: SeatState = { ...caller, id: "B", name: "Bob", hasActed: false };
const preflop: GameState = {
  config: { startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  handNumber: 1,
  buttonIndex: 0,
  smallBlindSeatId: "A",
  bigBlindSeatId: "B",
  street: "preflop",
  deck: [
    { rank: 2, suit: "hearts" },
    { rank: 4, suit: "clubs" },
    { rank: 7, suit: "spades" },
    { rank: 9, suit: "diamonds" },
  ],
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

describe("clockwiseSeats", () => {
  it("starts at the first seat for the opening deal and wraps around the table", () => {
    const third = { ...caller, id: "C" };
    const seats = [caller, bigBlind, third];

    expect(clockwiseSeats(seats, -1)).toEqual([caller, bigBlind, third]);
    expect(clockwiseSeats(seats, 1)).toEqual([third, caller, bigBlind]);
  });
});

describe("isSeatActive", () => {
  it("allows a folded player back next hand if still seated with chips", () => {
    expect(isSeatActive({ ...caller, hasFolded: true })).toBe(true);
    expect(isSeatActive({ ...caller, stack: 0 })).toBe(false);
    expect(isSeatActive({ ...caller, isSittingOut: true })).toBe(false);
  });
});

describe("canSeatAct", () => {
  it("allows a previous caller to respond but skips folded, all-in and absent seats", () => {
    expect(canSeatAct(caller)).toBe(true);
    expect(canSeatAct({ ...caller, hasFolded: true })).toBe(false);
    expect(canSeatAct({ ...caller, isAllIn: true, stack: 0 })).toBe(false);
    expect(canSeatAct({ ...caller, isSittingOut: true })).toBe(false);
  });
});

describe("recordAction", () => {
  it("logs only the extra chips and reopens betting after a full raise", () => {
    const action = { type: "raise", amount: 50 } satisfies PlayerAction;
    const raised = recordAction(preflop, bigBlind, action, 30);

    expect(raised).toMatchObject({
      actingSeatId: "A",
      currentBet: 50,
      minRaiseIncrement: 30,
      pot: 70,
      seats: [{ hasActed: false }, { hasActed: true, streetBet: 50, totalBet: 50, stack: 950 }],
      log: [{ street: "preflop", actorId: "B", actorName: "Bob", action, chipsDelta: 30 }],
    });
    expect(preflop.seats[0]?.hasActed).toBe(true);
    expect(preflop.log).toEqual([]);
  });

  it("keeps the call pending without reopening betting after a short all-in", () => {
    const short = { ...bigBlind, stack: 10 };
    const state = { ...preflop, seats: [caller, short] };
    const raised = recordAction(state, short, { type: "all-in" }, 10);

    expect(raised).toMatchObject({
      actingSeatId: "A",
      currentBet: 30,
      minRaiseIncrement: 20,
      seats: [{ hasActed: true }, { stack: 0, isAllIn: true }],
      result: null,
    });
  });
});

describe("advanceHand", () => {
  it("waits for the big blind's option before dealing the flop", () => {
    const pending = advanceHand({ ...preflop, actingSeatId: null }, 0);
    expect(pending).toMatchObject({ street: "preflop", actingSeatId: "B", communityCards: [] });

    const seats = [caller, { ...bigBlind, hasActed: true }];
    const flop = advanceHand({ ...pending, seats }, 1);

    expect(flop).toMatchObject({
      street: "flop",
      actingSeatId: "B",
      currentBet: 0,
      pot: 40,
      seats: [
        { streetBet: 0, totalBet: 20, hasActed: false },
        { streetBet: 0, totalBet: 20, hasActed: false },
      ],
    });
    expect(flop.communityCards).toEqual(preflop.deck.slice(0, 3));
    expect(flop.deck).toEqual([{ rank: 9, suit: "diamonds" }]);
  });
});
