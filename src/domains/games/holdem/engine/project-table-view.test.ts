import { describe, expect, it } from "vitest";

import type { GameState, HandResult, SeatState } from "../types/game.ts";
import { projectTableView } from "./project-table-view.ts";

const alice: SeatState = {
  id: "A",
  name: "Alice",
  kind: "human",
  stack: 900,
  holeCards: [
    { rank: 14, suit: "hearts" },
    { rank: 13, suit: "hearts" },
  ],
  streetBet: 0,
  totalBet: 100,
  hasFolded: false,
  isAllIn: false,
  hasActed: false,
  actedAtBet: null,
  isSittingOut: false,
};
const bob: SeatState = {
  ...alice,
  id: "B",
  name: "Bob",
  holeCards: [
    { rank: 12, suit: "clubs" },
    { rank: 11, suit: "clubs" },
  ],
};
const carol: SeatState = {
  ...alice,
  id: "C",
  name: "Carol",
  stack: 0,
  totalBet: 40,
  isAllIn: true,
  holeCards: [
    { rank: 9, suit: "spades" },
    { rank: 8, suit: "spades" },
  ],
};
const state: GameState = {
  config: { startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  handNumber: 1,
  buttonIndex: 2,
  smallBlindSeatId: "A",
  bigBlindSeatId: "B",
  street: "river",
  deck: [{ rank: 7, suit: "diamonds" }],
  communityCards: [
    { rank: 2, suit: "hearts" },
    { rank: 3, suit: "diamonds" },
    { rank: 4, suit: "spades" },
    { rank: 6, suit: "clubs" },
    { rank: 10, suit: "diamonds" },
  ],
  pot: 240,
  currentBet: 0,
  minRaiseIncrement: 20,
  actingSeatId: "A",
  seats: [alice, bob, carol],
  log: [],
  result: null,
  matchWinnerId: null,
};
const result: HandResult = {
  reason: "showdown",
  winners: ["A"],
  potAwarded: 240,
  payouts: { A: 240 },
  potBreakdown: [],
  showdowns: [],
};

describe("projectTableView", () => {
  it("copies the viewer's cards and omits private data from the wire format", () => {
    const view = projectTableView(state, "A");
    const json = JSON.stringify(view);

    expect(view.seats).toMatchObject([
      { holeCards: alice.holeCards, holeCardCount: 2 },
      { holeCards: null, holeCardCount: 2 },
      { holeCards: null, holeCardCount: 2 },
    ]);
    expect(view.seats[0]?.holeCards).not.toBe(alice.holeCards);
    expect(view).not.toHaveProperty("deck");
    expect(json).not.toContain('"deck"');
    for (const card of [...bob.holeCards, ...carol.holeCards, ...state.deck]) {
      expect(json).not.toContain(JSON.stringify(card));
    }
  });

  it("hides every hand from spectators during play", () => {
    const view = projectTableView(state, null);
    expect(view.seats.map((seat) => seat.holeCards)).toEqual([null, null, null]);
  });

  it("includes the main pot and the side pot without unmatched chips", () => {
    const view = projectTableView(
      {
        ...state,
        seats: [{ ...alice, totalBet: 150, streetBet: 50, stack: 850 }, bob, carol],
        currentBet: 50,
        pot: 290,
        actingSeatId: "B",
      },
      null,
    );

    expect(view.sidePots).toEqual([
      { amount: 120, eligibleSeatIds: ["A", "B", "C"] },
      { amount: 120, eligibleSeatIds: ["A", "B"] },
    ]);
  });

  it("keeps the winner's hand private after a fold even on the showdown street", () => {
    const view = projectTableView(
      {
        ...state,
        street: "showdown",
        actingSeatId: null,
        seats: [alice, { ...bob, hasFolded: true }, { ...carol, isAllIn: false, hasFolded: true }],
        result: { ...result, reason: "fold" },
      },
      "B",
    );

    expect(view.seats.map((seat) => seat.holeCards)).toEqual([null, bob.holeCards, null]);
  });

  it("requires both the showdown street and a showdown result", () => {
    const pending = projectTableView({ ...state, street: "showdown" }, null);
    const early = projectTableView({ ...state, result }, null);

    expect(pending.seats.map((seat) => seat.holeCards)).toEqual([null, null, null]);
    expect(early.seats.map((seat) => seat.holeCards)).toEqual([null, null, null]);
  });

  it("reveals only live hands with cards to spectators at showdown", () => {
    const view = projectTableView(
      {
        ...state,
        street: "showdown",
        actingSeatId: null,
        result,
        seats: [
          alice,
          { ...bob, hasFolded: true },
          carol,
          { ...alice, id: "D", name: "Dan", isSittingOut: true, holeCards: [], totalBet: 0 },
        ],
      },
      null,
    );

    expect(view.seats).toMatchObject([
      { holeCards: alice.holeCards, holeCardCount: 2 },
      { holeCards: null, holeCardCount: 2 },
      { holeCards: carol.holeCards, holeCardCount: 2 },
      { holeCards: null, holeCardCount: 0 },
    ]);
    expect(view.seats[2]?.holeCards).not.toBe(carol.holeCards);
    expect(view).not.toHaveProperty("deck");
  });
});
