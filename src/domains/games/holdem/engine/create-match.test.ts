// cspell:words preflop
import { describe, expect, it } from "vitest";

import type { GameState, SeatSetup } from "../types/game.ts";
import { applyAction } from "./apply-action.ts";
import { createMatch } from "./create-match.ts";

function player(id: string, stack = 1000): SeatSetup {
  return { id, name: id, kind: "human", stack };
}

/** 정산 후 모든 칩이 플레이어들의 스택으로 돌아가고 남은 차례가 없는지 확인합니다. */
function expectChipsConserved(state: GameState, startingTotal: number) {
  expect(state.result).not.toBeNull();
  expect(state.actingSeatId).toBeNull();
  expect(state.pot).toBe(0);
  expect(state.seats.reduce((sum, seat) => sum + seat.stack, 0)).toBe(startingTotal);
}

describe("createMatch", () => {
  it("rejects a sparse seat array even when its prototype supplies the missing seat", () => {
    const seats = [player("A")];
    seats.length = 2;
    Object.setPrototypeOf(seats, [player("A"), player("B")]);

    expect(() => createMatch(seats)).toThrow(RangeError);
  });

  it.for(["id", "name", "kind"])("rejects an inherited seat %s without reading it", (key) => {
    const seat = player("A");
    Reflect.deleteProperty(seat, key);
    let reads = 0;
    Object.setPrototypeOf(seat, {
      get [key]() {
        reads++;
        return key === "kind" ? "human" : "A";
      },
    });

    expect(() => createMatch([seat, player("B")])).toThrow(RangeError);
    expect(reads).toBe(0);
  });

  it.each([
    { key: "id", value: 1 },
    { key: "name", value: null },
    { key: "kind", value: "admin" },
  ])("rejects an invalid seat $key", ({ key, value }) => {
    const seat = player("A");
    Reflect.set(seat, key, value);

    expect(() => createMatch([seat, player("B")])).toThrow(RangeError);
  });

  it("copies each seat field once", () => {
    const reads = { id: 0, name: 0, kind: 0, stack: 0 };
    const seat: SeatSetup = {
      get id() {
        return ++reads.id === 1 ? "A" : "B";
      },
      get name() {
        return ++reads.name === 1 ? "Alice" : "Bob";
      },
      get kind(): SeatSetup["kind"] {
        return ++reads.kind === 1 ? "bot" : "human";
      },
      get stack() {
        return ++reads.stack === 1 ? 100 : 0;
      },
    };

    const match = createMatch([seat, player("B")]);

    expect(match.seats[0]).toMatchObject({ id: "A", name: "Alice", kind: "bot", stack: 90 });
    expect(reads).toEqual({ id: 1, name: 1, kind: 1, stack: 1 });
  });

  it("rejects invalid seat counts and missing or repeated IDs", () => {
    expect(() => createMatch([player("A")])).toThrow(RangeError);
    expect(() => createMatch(Array.from("ABCDEFG", (id) => player(id)))).toThrow(RangeError);
    expect(() => createMatch([player("A"), player("")])).toThrow(RangeError);
    expect(() => createMatch([player("A"), player("  ")])).toThrow(RangeError);
    expect(() => createMatch([player("A"), player("A")])).toThrow(RangeError);
  });

  it.each([
    { bigBlind: undefined },
    { bigBlind: -20 },
    { bigBlind: 1.5 },
    { smallBlind: 21, bigBlind: 20 },
    { smallBlind: 0 },
    { startingStack: 0 },
    { startingStack: Number.MAX_SAFE_INTEGER + 1 },
  ])("rejects invalid match settings %j", (config) => {
    expect(() => createMatch([player("A"), player("B")], config)).toThrow(RangeError);
  });

  it.each([undefined, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    "rejects an explicit seat stack of %s",
    (stack) => {
      expect(() => createMatch([{ ...player("A"), stack }, player("B")])).toThrow(RangeError);
    },
  );

  it("accepts the largest safe chip total and rejects larger totals", () => {
    const max = Number.MAX_SAFE_INTEGER;
    expect(() => createMatch([player("A", max - 100), player("B", 100)])).not.toThrow();
    expect(() => createMatch([player("A", max), player("B", 1)])).toThrow(RangeError);
    expect(() => createMatch([player("A", max), player("B", max)])).toThrow(RangeError);
  });

  it("reads each setting once and ignores unknown properties", () => {
    const reads = { startingStack: 0, smallBlind: 0, bigBlind: 0 };
    const config = {
      get startingStack() {
        return 200 * ++reads.startingStack;
      },
      get smallBlind() {
        return 15 * ++reads.smallBlind;
      },
      get bigBlind() {
        return 15 * ++reads.bigBlind;
      },
      extra: true,
      get unknown() {
        throw new Error("Unexpected access");
      },
    };

    const match = createMatch([player("A"), player("B")], config);

    expect(reads).toEqual({ startingStack: 1, smallBlind: 1, bigBlind: 1 });
    expect(match.config).toStrictEqual({ startingStack: 200, smallBlind: 15, bigBlind: 15 });
  });

  it("posts the heads-up button's small blind and reverses the action after the flop", () => {
    const first = createMatch(
      [{ id: "A", name: "Alice", kind: "human" }, player("B", 300)],
      { startingStack: 200 },
      () => 0.5,
    );
    expect(first).toMatchObject({
      handNumber: 1,
      buttonIndex: 0,
      smallBlindSeatId: "A",
      bigBlindSeatId: "B",
      actingSeatId: "A",
      pot: 30,
      currentBet: 20,
      seats: [
        { stack: 190, streetBet: 10, totalBet: 10, actedAtBet: null },
        { stack: 280, streetBet: 20, totalBet: 20, actedAtBet: null },
      ],
    });
    expect(first.deck).toHaveLength(48);
    expect(first.seats.map((seat) => seat.holeCards.length)).toEqual([2, 2]);

    const called = applyAction(first, { type: "call" }, "A");
    expect(called).toMatchObject({ actingSeatId: "B", pot: 40, street: "preflop" });
    expect(called.log).toEqual([
      {
        street: "preflop",
        actorId: "A",
        actorName: "Alice",
        action: { type: "call" },
        chipsDelta: 10,
      },
    ]);
    const flop = applyAction(called, { type: "check" }, "B");
    expect(flop).toMatchObject({
      street: "flop",
      actingSeatId: "B",
      currentBet: 0,
      seats: [
        { streetBet: 0, totalBet: 20, hasActed: false },
        { streetBet: 0, totalBet: 20, hasActed: false },
      ],
    });
    expect(flop.communityCards).toEqual(first.deck.slice(0, 3));
    expect(first.pot).toBe(30);
    expect(first.log).toEqual([]);
    expect(first.seats[0]?.stack).toBe(190);
  });

  it("starts four-handed action after the big blind and then left of the button", () => {
    const first = createMatch([player("A"), player("B"), player("C"), player("D")]);
    expect(first).toMatchObject({
      smallBlindSeatId: "B",
      bigBlindSeatId: "C",
      actingSeatId: "D",
    });
    const button = applyAction(first, { type: "call" }, "D");
    const small = applyAction(button, { type: "call" }, "A");
    const big = applyAction(small, { type: "call" }, "B");
    const flop = applyAction(big, { type: "check" }, "C");
    expect(flop).toMatchObject({ actingSeatId: "B", street: "flop", pot: 80 });
  });

  it("deals twelve distinct hole cards and skips a short big blind at a full table", () => {
    const first = createMatch([
      player("A"),
      player("B"),
      player("C", 5),
      player("D"),
      player("E"),
      player("F"),
    ]);
    expect(first.seats[2]).toMatchObject({ stack: 0, isAllIn: true, streetBet: 5 });
    expect(first).toMatchObject({ actingSeatId: "D", pot: 15, currentBet: 20 });
    const cards = first.seats.flatMap((seat) => seat.holeCards);
    expect(cards).toHaveLength(12);
    expect(first.deck).toHaveLength(40);
    const identities = [...cards, ...first.deck].map(({ rank, suit }) => `${rank}-${suit}`);
    expect(new Set(identities).size).toBe(52);

    let state = first;
    for (const id of ["D", "E", "F", "A", "B"]) {
      state = applyAction(state, { type: "call" }, id);
    }
    expect(state).toMatchObject({ street: "flop", actingSeatId: "B", pot: 105 });
    expect(applyAction(state, { type: "check" }).actingSeatId).toBe("D");
  });

  it("ends without dealing when no seat has chips", () => {
    const empty = createMatch([player("A", 0), player("B", 0)]);
    expect(empty).toMatchObject({ actingSeatId: null, matchWinnerId: null, deck: [] });
    expect(empty.seats.map((seat) => seat.id)).toEqual(["A", "B"]);
    expect(empty.seats.every((seat) => seat.isSittingOut)).toBe(true);
    expect(() => applyAction(empty, { type: "check" })).toThrow(Error);
  });

  it("runs out short blinds immediately unless a call remains", () => {
    const covered = createMatch([player("A", 100), player("B", 5)]);
    expect(covered.communityCards).toHaveLength(5);
    expect(covered.result).toMatchObject({ reason: "showdown", potAwarded: 10 });
    expect(covered.log).toEqual([]);
    expectChipsConserved(covered, 105);

    const both = createMatch([player("A", 8), player("B", 12)]);
    expect(both.result?.potAwarded).toBe(16);
    expectChipsConserved(both, 20);

    const pending = createMatch([player("A", 100), player("B", 15)]);
    expect(pending).toMatchObject({ actingSeatId: "A", currentBet: 15, result: null });
    const called = applyAction(pending, { type: "call" });
    expect(called.result?.potAwarded).toBe(30);
    expectChipsConserved(called, 115);
  });
});
