// cspell:words preflop
import { describe, expect, it } from "vitest";

import type { GameState, SeatState } from "../types/game.ts";
import { advanceHand } from "./advance-hand.ts";
import { calculateSidePots } from "./calculate-side-pots.ts";

const caller: SeatState = {
  id: "A",
  name: "Alice",
  kind: "human",
  stack: 980,
  streetBet: 20,
  totalBet: 20,
  holeCards: [
    { rank: 12, suit: "clubs" },
    { rank: 12, suit: "hearts" },
  ],
  hasFolded: false,
  isAllIn: false,
  hasActed: true,
  actedAtBet: 20,
  isSittingOut: false,
};
const bigBlind: SeatState = {
  ...caller,
  id: "B",
  name: "Bob",
  holeCards: [
    { rank: 14, suit: "clubs" },
    { rank: 14, suit: "hearts" },
  ],
  hasActed: false,
  actedAtBet: null,
};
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
    { rank: 11, suit: "clubs" },
  ],
  communityCards: [],
  pot: 40,
  currentBet: 20,
  minRaiseIncrement: 20,
  actingSeatId: null,
  seats: [caller, bigBlind],
  log: [],
  result: null,
  matchWinnerId: null,
};

const shove = {
  ...caller,
  stack: 0,
  streetBet: 1000,
  totalBet: 1000,
  actedAtBet: 1000,
  isAllIn: true,
};

describe("advanceHand", () => {
  it("waits for the big blind's option before dealing the flop", () => {
    expect(advanceHand(preflop, 0)).toMatchObject({
      street: "preflop",
      actingSeatId: "B",
      communityCards: [],
    });
  });

  it.each([
    ["preflop", "flop", 0, 3],
    ["flop", "turn", 3, 4],
    ["turn", "river", 4, 5],
  ] as const)("resets every seat from %s to %s", (street, nextStreet, before, after) => {
    const state = {
      ...preflop,
      street,
      deck: preflop.deck.slice(before),
      communityCards: preflop.deck.slice(0, before),
      seats: [caller, { ...bigBlind, hasActed: true, actedAtBet: 20 }],
    };

    const next = advanceHand(state, 1);

    expect(next).toMatchObject({
      street: nextStreet,
      actingSeatId: "B",
      currentBet: 0,
      minRaiseIncrement: 20,
      pot: 40,
      seats: [
        { streetBet: 0, totalBet: 20, hasActed: false, actedAtBet: null },
        { streetBet: 0, totalBet: 20, hasActed: false, actedAtBet: null },
      ],
    });
    expect(next.communityCards).toEqual(preflop.deck.slice(0, after));
    expect(next.deck).toEqual(preflop.deck.slice(after));
  });

  it("refunds 980 of a 1000 shove when the big blind folds for 20", () => {
    const folded = { ...bigBlind, hasFolded: true, hasActed: true, actedAtBet: 1000 };
    const seats = [shove, folded];
    const { uncalledRefunds } = calculateSidePots(
      seats.map(({ id, totalBet, hasFolded }) => ({ seatId: id, totalBet, hasFolded })),
    );

    const end = advanceHand({ ...preflop, seats, pot: 1020, currentBet: 1000 }, 1);

    expect(uncalledRefunds).toEqual({ A: 980 });
    expect(end.result).toEqual({
      reason: "fold",
      winners: ["A"],
      potAwarded: 40,
      payouts: { A: 40 },
      potBreakdown: [{ potIndex: 0, amount: 40, winners: ["A"], shares: { A: 40 } }],
      showdowns: [],
    });
    expect(end.seats.map(({ stack }) => stack)).toEqual([1020, 980]);
    expect(end.seats.reduce((sum, seat) => sum + seat.stack, 0)).toBe(2000);
    expect(end.pot).toBe(0);
    expect(end.actingSeatId).toBeNull();
    expect(end.communityCards).toEqual([]);
  });

  it("keeps the fold winner with a zero payout when the entire bet is uncalled", () => {
    const folded = { ...bigBlind, hasFolded: true, streetBet: 0, totalBet: 0, stack: 1000 };
    const end = advanceHand({ ...preflop, seats: [shove, folded], pot: 1000, currentBet: 1000 }, 1);

    expect(end.result).toEqual({
      reason: "fold",
      winners: ["A"],
      potAwarded: 0,
      payouts: { A: 0 },
      potBreakdown: [],
      showdowns: [],
    });
    expect(end.seats.map(({ stack }) => stack)).toEqual([1000, 1000]);
    expect(end.pot).toBe(0);
  });

  it("settles the river after both players check without dealing any more cards", () => {
    const river: GameState = {
      ...preflop,
      street: "river",
      currentBet: 0,
      communityCards: preflop.deck,
      deck: [],
      seats: preflop.seats.map((seat) => ({
        ...seat,
        streetBet: 0,
        hasActed: true,
        actedAtBet: 0,
      })),
    };

    const end = advanceHand(river, 0);

    expect(end.street).toBe("showdown");
    expect(end.communityCards).toEqual(river.communityCards);
    expect(end.result?.payouts).toEqual({ B: 40 });
    expect(end.seats.map(({ stack }) => stack)).toEqual([980, 1020]);
    expect(end.pot).toBe(0);
  });

  it("returns the excess to the losing hand before awarding the showdown pot", () => {
    const short = { ...bigBlind, stack: 0, isAllIn: true, hasActed: true, actedAtBet: 1000 };
    const end = advanceHand({ ...preflop, seats: [shove, short], pot: 1020, currentBet: 1000 }, 1);

    expect(end.street).toBe("showdown");
    expect(end.communityCards).toEqual(preflop.deck);
    expect(end.result).toMatchObject({ reason: "showdown", potAwarded: 40, payouts: { B: 40 } });
    expect(end.seats.map(({ stack }) => stack)).toEqual([980, 40]);
    expect(end.matchWinnerId).toBeNull();
    expect(end.pot).toBe(0);
  });
});
