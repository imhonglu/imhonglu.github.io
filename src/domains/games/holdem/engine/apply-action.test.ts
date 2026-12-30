import { describe, expect, it } from "vitest";

import type { Rank } from "../constants/cards.ts";
import type { Card } from "../types/card.ts";
import type { GameState, PlayerAction, SeatSetup } from "../types/game.ts";
import { applyAction } from "./apply-action.ts";
import { createMatch } from "./create-match.ts";
import { startNextHand } from "./start-next-hand.ts";

function player(id: string, stack = 1000): SeatSetup {
  return { id, name: id, kind: "human", stack };
}

/** 정산 후 모든 칩이 스택으로 돌아가고 누구의 차례도 남지 않았는지 확인합니다. */
function expectChipsConserved(state: GameState, startingTotal: number) {
  expect(state.result).not.toBeNull();
  expect(state.actingSeatId).toBeNull();
  expect(state.pot).toBe(0);
  expect(state.seats.reduce((sum, seat) => sum + seat.stack, 0)).toBe(startingTotal);
}

/** 보드에 페어가 없도록 하고 뒤쪽 좌석일수록 더 높은 포켓 페어를 배정합니다. */
function withPocketPairs(state: GameState): GameState {
  const ranks: readonly Rank[] = [12, 13, 14];
  const seats = state.seats.map((seat, index) => {
    const rank = ranks[index];
    if (rank === undefined) {
      throw new RangeError("Expected at most three pocket pairs.");
    }
    const holeCards: Card[] = [
      { rank, suit: "spades" },
      { rank, suit: "clubs" },
    ];
    return { ...seat, holeCards };
  });

  return {
    ...state,
    seats,
    deck: [
      { rank: 2, suit: "hearts" },
      { rank: 4, suit: "diamonds" },
      { rank: 7, suit: "clubs" },
      { rank: 9, suit: "hearts" },
      { rank: 11, suit: "diamonds" },
    ],
  };
}

describe("applyAction", () => {
  it("rejects inherited action types and raise amounts", () => {
    const first = createMatch([player("A"), player("B")]);
    const fold: PlayerAction = Object.create({ type: "fold" });
    const raise: PlayerAction = { type: "raise", amount: 40 };
    Reflect.deleteProperty(raise, "amount");
    Object.setPrototypeOf(raise, { amount: 40 });

    expect(() => applyAction(first, fold)).toThrow(RangeError);
    expect(() => applyAction(first, raise)).toThrow(RangeError);
    expect(first.log).toEqual([]);
  });

  it.for(["type", "amount"])("rejects %s from Object.prototype without reading it", (key) => {
    const first = createMatch([player("A"), player("B")]);
    const action: PlayerAction = { type: "raise", amount: 40 };
    Reflect.deleteProperty(action, key);
    const original = Object.getOwnPropertyDescriptor(Object.prototype, key);
    let reads = 0;
    let caught: unknown;
    try {
      Object.defineProperty(Object.prototype, key, {
        configurable: true,
        get() {
          reads++;
          return key === "type" ? "raise" : 40;
        },
      });
      applyAction(first, action);
    } catch (error) {
      caught = error;
    } finally {
      if (original) {
        Object.defineProperty(Object.prototype, key, original);
      } else {
        Reflect.deleteProperty(Object.prototype, key);
      }
    }

    expect(caught).toBeInstanceOf(RangeError);
    expect(reads).toBe(0);
  });

  it("applies and logs the first values of changing action getters", () => {
    const first = createMatch([player("A"), player("B")]);
    let typeReads = 0;
    let amountReads = 0;
    const raised = applyAction(first, {
      get type(): "raise" | "bet" {
        return ++typeReads === 1 ? "raise" : "bet";
      },
      get amount() {
        return ++amountReads === 1 ? 40 : -1;
      },
    });

    expect(raised.currentBet).toBe(40);
    expect(raised.log[0]?.action).toStrictEqual({ type: "raise", amount: 40 });
    expect([typeReads, amountReads]).toEqual([1, 1]);
  });

  it("records only the fields allowed for each action", () => {
    const first = createMatch([player("A"), player("B")]);
    const raise = { type: "raise", amount: 40, privateCards: first.deck } as const;
    const call = { type: "call", amount: 40, privateCards: first.deck } as const;

    const raised = applyAction(first, raise);
    const called = applyAction(raised, call);

    expect(called.log.map(({ action }) => action)).toStrictEqual([
      { type: "raise", amount: 40 },
      { type: "call" },
    ]);
  });

  it("rejects out-of-turn decisions and illegal actions without changing the state", () => {
    const first = createMatch([player("A"), player("B")]);
    const original = structuredClone(first);
    const illegal: PlayerAction[] = [
      { type: "check" },
      { type: "bet", amount: 40 },
      { type: "raise", amount: 39 },
      { type: "raise", amount: 40.5 },
      { type: "raise", amount: 1001 },
      { type: "raise", amount: Number.NaN },
    ];
    expect(() => applyAction(first, { type: "call" }, "B")).toThrow(Error);
    for (const action of illegal) {
      expect(() => applyAction(first, action)).toThrow(RangeError);
    }
    expect(first).toEqual(original);
  });

  it("uses street totals, reopens full raises and resets the minimum on the turn", () => {
    const first = createMatch([player("A"), player("B")]);
    const called = applyAction(first, { type: "call" });
    expect(() => applyAction(called, { type: "call" })).toThrow(RangeError);
    const flop = applyAction(called, { type: "check" });
    expect(() => applyAction(flop, { type: "raise", amount: 40 })).toThrow(RangeError);
    expect(() => applyAction(flop, { type: "bet", amount: 19 })).toThrow(RangeError);
    expect(() => applyAction(flop, { type: "bet", amount: 981 })).toThrow(RangeError);
    const bet = applyAction(flop, { type: "bet", amount: 30 }, "B");
    expect(bet).toMatchObject({ currentBet: 30, minRaiseIncrement: 30, pot: 70 });
    expect(() => applyAction(bet, { type: "raise", amount: 59 })).toThrow(RangeError);
    const raised = applyAction(bet, { type: "raise", amount: 60 }, "A");
    expect(raised.seats[1]?.hasActed).toBe(false);

    const again = applyAction(raised, { type: "raise", amount: 110 }, "B");
    expect(again).toMatchObject({ minRaiseIncrement: 50, currentBet: 110, pot: 210 });
    expect(again.seats[1]).toMatchObject({ streetBet: 110, totalBet: 130, stack: 870 });
    const turn = applyAction(again, { type: "call" }, "A");
    expect(turn).toMatchObject({
      street: "turn",
      pot: 260,
      minRaiseIncrement: 20,
      actingSeatId: "B",
    });
    expect(turn.communityCards).toEqual(first.deck.slice(0, 4));
  });

  it("requires calls after a short all-in without reopening a raise", () => {
    const first = createMatch([player("A"), player("B"), player("C", 75)]);
    const raised = applyAction(first, { type: "raise", amount: 60 }, "A");
    const called = applyAction(raised, { type: "call" }, "B");
    const short = applyAction(called, { type: "all-in" }, "C");
    expect(short).toMatchObject({
      currentBet: 75,
      minRaiseIncrement: 40,
      actingSeatId: "A",
      seats: [{ hasActed: true }, { hasActed: true }, { isAllIn: true, stack: 0 }],
    });
    expect(() => applyAction(short, { type: "raise", amount: 115 })).toThrow(RangeError);
    expect(() => applyAction(short, { type: "all-in" })).toThrow(RangeError);
    const next = applyAction(short, { type: "call" }, "A");
    expect(next.actingSeatId).toBe("B");
    const flop = applyAction(next, { type: "call" }, "B");
    expect(flop).toMatchObject({ street: "flop", actingSeatId: "B", pot: 225 });
  });

  it("allows only a call or fold when the only opponent is all-in", () => {
    const first = createMatch([player("A", 100), player("B", 1000)]);
    const shoved = applyAction(first, { type: "all-in" }, "A");

    expect(() => applyAction(shoved, { type: "raise", amount: 180 }, "B")).toThrow(RangeError);
    expect(() => applyAction(shoved, { type: "all-in" }, "B")).toThrow(RangeError);
    expect(() => applyAction(shoved, { type: "check" }, "B")).toThrow(RangeError);
    expect(() => applyAction(shoved, { type: "bet", amount: 180 }, "B")).toThrow(RangeError);

    const called = applyAction(shoved, { type: "call" }, "B");
    expect(called.result).toMatchObject({ reason: "showdown", potAwarded: 200 });
    expectChipsConserved(called, 1100);

    const folded = applyAction(shoved, { type: "fold" }, "B");
    expect(folded.result).toMatchObject({ reason: "fold", potAwarded: 40, payouts: { A: 40 } });
    expect(folded.seats.map((seat) => seat.stack)).toEqual([120, 980]);
    expectChipsConserved(folded, 1100);
  });

  it("reopens betting when successive short all-ins add up to a full raise", () => {
    const first = createMatch([player("A", 130), player("B", 170), player("C"), player("D")]);
    const raised = applyAction(first, { type: "raise", amount: 90 }, "D");
    const short = applyAction(raised, { type: "all-in" }, "A");
    const second = applyAction(short, { type: "all-in" }, "B");
    const called = applyAction(second, { type: "call" }, "C");

    expect(called).toMatchObject({ actingSeatId: "D", currentBet: 170, minRaiseIncrement: 70 });
    expect(called.seats[3]?.actedAtBet).toBe(90);
    expect(() => applyAction(called, { type: "raise", amount: 239 }, "D")).toThrow(RangeError);
    const reopened = applyAction(called, { type: "raise", amount: 240 }, "D");
    expect(reopened).toMatchObject({ actingSeatId: "C", currentBet: 240, pot: 710 });
    expect(reopened.seats[3]).toMatchObject({ streetBet: 240, stack: 760 });
  });

  it("refunds the uncalled big blind on a fold and rejects further decisions", () => {
    const first = createMatch([player("A"), player("B")]);
    const end = applyAction(first, { type: "fold" });
    expect(end.result).toMatchObject({
      reason: "fold",
      potAwarded: 20,
      payouts: { B: 20 },
      winners: ["B"],
      showdowns: [],
    });
    expect(end.seats.map((seat) => seat.stack)).toEqual([990, 1010]);
    expect(end.communityCards).toEqual([]);
    expectChipsConserved(end, 2000);
    expect(() => applyAction(end, { type: "fold" })).toThrow(Error);
  });

  it("refunds the unmatched part of a losing heads-up shove", () => {
    const first = withPocketPairs(createMatch([player("A", 250), player("B", 100)]));
    const raised = applyAction(first, { type: "raise", amount: 250 });
    expect(raised.seats[0]).toMatchObject({ stack: 0, isAllIn: true, streetBet: 250 });
    const end = applyAction(raised, { type: "call" });
    expect(end.communityCards).toHaveLength(5);
    expect(end.result).toMatchObject({ reason: "showdown", potAwarded: 200, payouts: { B: 200 } });
    expect(end.seats.map((seat) => seat.stack)).toEqual([150, 200]);
    expect(end.matchWinnerId).toBeNull();
    expectChipsConserved(end, 350);
  });

  it("runs out only the two missing cards after a full-stack flop bet", () => {
    const first = withPocketPairs(createMatch([player("A", 100), player("B", 100)]));
    const flop = applyAction(applyAction(first, { type: "call" }), { type: "check" });
    const bet = applyAction(flop, { type: "bet", amount: 80 }, "B");
    expect(bet.seats[1]).toMatchObject({ stack: 0, isAllIn: true, streetBet: 80, totalBet: 100 });
    const end = applyAction(bet, { type: "call" }, "A");
    expect(end.communityCards).toEqual(first.deck);
    expect(end.result?.payouts).toEqual({ B: 200 });
    expectChipsConserved(end, 200);
  });

  it("awards the main and side pots to different hands and returns the excess", () => {
    const first = withPocketPairs(
      createMatch([player("A", 500), player("B", 300), player("C", 100)]),
    );
    const large = applyAction(first, { type: "all-in" }, "A");
    const medium = applyAction(large, { type: "all-in" }, "B");
    const end = applyAction(medium, { type: "all-in" }, "C");
    expect(end.result?.potBreakdown).toEqual([
      { potIndex: 0, amount: 300, winners: ["C"], shares: { C: 300 } },
      { potIndex: 1, amount: 400, winners: ["B"], shares: { B: 400 } },
    ]);
    expect(end.result?.potAwarded).toBe(700);
    expect(end.result?.showdowns).toHaveLength(3);
    expect(end.seats.map((seat) => seat.stack)).toEqual([200, 400, 300]);
    expectChipsConserved(end, 900);
  });

  it("splits a tied board and gives the odd chip to the first winner left of the button", () => {
    const first = createMatch(
      [player("A"), player("B"), player("C")],
      { smallBlind: 1, bigBlind: 2 },
      () => 0.999,
    );
    const called = applyAction(first, { type: "call" }, "A");
    const folded = applyAction(called, { type: "fold" }, "B");
    let state = applyAction(folded, { type: "check" }, "C");
    for (const street of ["flop", "turn", "river"]) {
      expect(state.street).toBe(street);
      state = applyAction(state, { type: "check" }, "C");
      state = applyAction(state, { type: "check" }, "A");
    }
    expect(state.communityCards).toEqual(first.deck.slice(0, 5));
    expect(state.result?.showdowns.map(({ seatId }) => seatId)).toEqual(["A", "C"]);
    expect(state.result?.payouts).toEqual({ A: 2, C: 3 });
    expect(state.seats.map((seat) => seat.stack)).toEqual([1000, 999, 1001]);
    expectChipsConserved(state, 3000);
  });

  it("declares the last player with chips and does not deal another hand", () => {
    const first = withPocketPairs(createMatch([player("A", 100), player("B", 100)]));
    const end = applyAction(applyAction(first, { type: "all-in" }), { type: "call" });
    expect(end.matchWinnerId).toBe("B");
    expectChipsConserved(end, 200);
    const stopped = startNextHand(end);
    expect(stopped).toMatchObject({ handNumber: 1, matchWinnerId: "B", actingSeatId: null });
    expect(stopped.seats[0]?.isSittingOut).toBe(true);
    expect(stopped.result).toEqual(end.result);
    expectChipsConserved(stopped, 200);
  });
});
