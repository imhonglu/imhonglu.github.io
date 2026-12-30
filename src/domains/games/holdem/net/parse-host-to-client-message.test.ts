// cspell:words preflop
import { describe, expect, it } from "vitest";

import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { getLegalActions } from "../engine/get-legal-actions.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import type { HostToClientMessage, LobbySnapshot, P2pNoticeCode } from "../types/p2p-protocol.ts";
import { parseHostToClientMessage } from "./parse-host-to-client-message.ts";
import { serializeP2pMessage } from "./serialize-p2p-message.ts";

const lobby: LobbySnapshot = {
  roomCode: "PLAY23",
  hostPeerId: "host",
  status: "waiting",
  maxSeats: 6,
  seats: [
    { id: "A", name: "Alice", kind: "human", isHost: true },
    { id: "B", name: "Bob", kind: "bot", isHost: false },
  ],
};

describe("host lobby and notices", () => {
  it("round trips the lobby and normalizes room codes", () => {
    const raw = serializeP2pMessage({ type: "lobby", lobby });
    expect(parseHostToClientMessage(raw)).toEqual({ type: "lobby", lobby });
    const incoming = { type: "lobby", lobby: { ...lobby, roomCode: " play23 " } };
    expect(parseHostToClientMessage(incoming)).toEqual({ type: "lobby", lobby });
  });

  it("rejects inherited fields without invoking their getters", () => {
    let reads = 0;
    const prototype = {
      get type() {
        reads++;
        return "lobby";
      },
    };
    expect(parseHostToClientMessage({ __proto__: prototype, lobby })).toBeNull();
    expect(reads).toBe(0);
    const seats = [{ __proto__: lobby.seats[0] }];
    expect(parseHostToClientMessage({ type: "lobby", lobby: { ...lobby, seats } })).toBeNull();
  });

  it("rejects holes even when the prototype supplies a valid seat", () => {
    const seats: unknown[] = [];
    seats.length = 1;
    const incoming = { type: "lobby", lobby: { ...lobby, seats } };
    expect(parseHostToClientMessage(incoming)).toBeNull();

    Object.setPrototypeOf(seats, lobby.seats);
    expect(parseHostToClientMessage(incoming)).toBeNull();
  });

  it("rejects invalid lobby settings and seat fields", () => {
    const [seat] = lobby.seats;
    for (const change of [
      { roomCode: "bad" },
      { hostPeerId: " " },
      { status: "closed" },
      { maxSeats: 1 },
      { maxSeats: 2.5 },
      { maxSeats: 7 },
      { seats: null },
      { seats: [{ ...seat, id: 1 }] },
      { seats: [{ ...seat, name: false }] },
      { seats: [{ ...seat, kind: "guest" }] },
      { seats: [{ ...seat, isHost: 1 }] },
    ]) {
      const incoming = { type: "lobby", lobby: { ...lobby, ...change } };
      expect(parseHostToClientMessage(incoming)).toBeNull();
    }
  });

  it("accepts only known notice codes with string messages", () => {
    const codes: P2pNoticeCode[] = [
      "room-full",
      "match-in-progress",
      "illegal-action",
      "not-your-turn",
      "host-closed",
    ];
    for (const code of codes) {
      const raw = serializeP2pMessage({ type: "notice", code, message: "Update" });
      expect(parseHostToClientMessage(raw)).toEqual({ type: "notice", code, message: "Update" });
    }
    expect(parseHostToClientMessage({ type: "notice", code: "other", message: "" })).toBeNull();
    expect(parseHostToClientMessage({ type: "notice", code: "room-full", message: 1 })).toBeNull();
  });
});

describe("host table state", () => {
  const state = createMatch(lobby.seats, undefined, () => 0.5);
  const view = projectTableView(state, "A");
  const legalActions = getLegalActions(state, "A");
  const entry = { street: "preflop", actorId: "A", actorName: "Alice", chipsDelta: 30 };
  const legacyTable = {
    type: "table-state",
    actionSeq: 0,
    view,
    legalActions,
    statusMessage: "Your turn",
  } satisfies HostToClientMessage;
  const table = { ...legacyTable, tableStatus: null } satisfies HostToClientMessage;

  it("preserves a seat departure and normalizes a missing legacy table status to null", () => {
    const departure = {
      ...table,
      tableStatus: { code: "seat-left", seatName: "Bob" },
    } satisfies HostToClientMessage;

    expect(parseHostToClientMessage(serializeP2pMessage(departure))).toStrictEqual(departure);
    expect(parseHostToClientMessage(legacyTable)).toStrictEqual(table);
  });

  it.each([
    { tableStatus: { code: "unknown", seatName: "Bob" } },
    { tableStatus: { code: "seat-left", seatName: "" } },
    { tableStatus: { code: "seat-left", seatName: "   " } },
    { tableStatus: { code: "seat-left", seatName: 1 } },
    { tableStatus: 1 },
    { tableStatus: [] },
    { tableStatus: undefined },
  ])("rejects malformed table status %o", ({ tableStatus }) => {
    expect(parseHostToClientMessage({ ...table, tableStatus })).toBeNull();
  });

  it("round trips the projected table and discards private fields", () => {
    expect(parseHostToClientMessage(serializeP2pMessage(table))).toStrictEqual(table);
    const raw = JSON.stringify({ ...table, view: { ...view, deck: state.deck } });
    const parsed = parseHostToClientMessage(raw);
    expect(parsed).toStrictEqual(table);
    expect(parsed).not.toHaveProperty("view.deck");
  });

  it.each([
    { key: "actionSeq", value: table.actionSeq, message: { ...table, actionSeq: undefined } },
    {
      key: "code",
      value: "seat-left",
      message: { ...table, tableStatus: { seatName: "Bob" } },
    },
    {
      key: "seatName",
      value: "Bob",
      message: { ...table, tableStatus: { code: "seat-left" } },
    },
    {
      key: "canFold",
      value: legalActions.canFold,
      message: { ...table, legalActions: { ...legalActions, canFold: undefined } },
    },
    {
      key: "amount",
      value: 40,
      message: {
        ...table,
        view: { ...view, log: [{ ...entry, action: { type: "raise" } }] },
      },
    },
  ])("JSON에서 빠진 $key를 상속 getter로 읽지 않고 거부한다", ({ key, value, message }) => {
    const raw = JSON.stringify(message);
    let reads = 0;
    expect(Object.hasOwn(Object.prototype, key)).toBe(false);
    Object.defineProperty(Object.prototype, key, {
      configurable: true,
      get() {
        reads++;
        return value;
      },
    });

    let result: unknown;
    try {
      result = parseHostToClientMessage(raw);
    } finally {
      Reflect.deleteProperty(Object.prototype, key);
    }

    expect(result).toBeNull();
    expect(reads).toBe(0);
  });

  it("이전 형식의 JSON에서 상속된 tableStatus를 읽지 않고 null로 채운다", () => {
    const raw = JSON.stringify(legacyTable);
    let reads = 0;
    expect(Object.hasOwn(Object.prototype, "tableStatus")).toBe(false);
    Object.defineProperty(Object.prototype, "tableStatus", {
      configurable: true,
      get() {
        reads++;
        return { code: "seat-left", seatName: "Bob" };
      },
    });

    let result: unknown;
    try {
      result = parseHostToClientMessage(raw);
    } finally {
      Reflect.deleteProperty(Object.prototype, "tableStatus");
    }

    expect(reads).toBe(0);
    expect(result).toStrictEqual(table);
  });

  it("requires a nonnegative safe integer actionSeq", () => {
    expect(
      parseHostToClientMessage({
        type: table.type,
        view,
        legalActions,
        statusMessage: table.statusMessage,
      }),
    ).toBeNull();
    for (const actionSeq of [-1, 1.5, "1", Number.MAX_SAFE_INTEGER + 1]) {
      expect(parseHostToClientMessage({ ...table, actionSeq })).toBeNull();
    }
  });

  it("requires own log action fields and reads a changing amount once", () => {
    const parse = (action: unknown) =>
      parseHostToClientMessage({ ...table, view: { ...view, log: [{ ...entry, action }] } });

    expect(parse({ __proto__: { type: "call" } })).toBeNull();
    expect(parse({ type: "raise", __proto__: { amount: 40 } })).toBeNull();

    let reads = 0;
    const parsed = parse({
      type: "raise",
      get amount() {
        return ++reads === 1 ? 40 : -1;
      },
    });
    expect(parsed).toMatchObject({ view: { log: [{ action: { type: "raise", amount: 40 } }] } });
    expect(reads).toBe(1);
  });

  it("reads nested fields once without accessing extra fields", () => {
    let potReads = 0;
    let deckReads = 0;
    const incoming = {
      ...view,
      get pot() {
        return ++potReads === 1 ? view.pot : -1;
      },
      get deck() {
        deckReads++;
        return state.deck;
      },
    };
    expect(parseHostToClientMessage({ ...table, view: incoming })).toStrictEqual(table);
    expect(potReads).toBe(1);
    expect(deckReads).toBe(0);
  });

  it("defaults a missing status to null and rejects other missing fields", () => {
    expect(
      parseHostToClientMessage({
        type: table.type,
        actionSeq: table.actionSeq,
        view,
        legalActions,
      }),
    ).toEqual({
      ...table,
      statusMessage: null,
    });
    expect(parseHostToClientMessage({ ...table, statusMessage: 1 })).toBeNull();
    for (const field of Object.keys(view)) {
      const partial = Object.fromEntries(Object.entries(view).filter(([key]) => key !== field));
      expect({ field, result: parseHostToClientMessage({ ...table, view: partial }) }).toEqual({
        field,
        result: null,
      });
    }
    for (const field of Object.keys(legalActions)) {
      const entries = Object.entries(legalActions).filter(([key]) => key !== field);
      const incoming = { ...table, legalActions: Object.fromEntries(entries) };
      expect({ field, result: parseHostToClientMessage(incoming) }).toEqual({
        field,
        result: null,
      });
    }
  });

  it("rejects malformed cards, seats, pots, bets and log entries", () => {
    const [first, second] = view.seats;
    for (const change of [
      { config: { ...view.config, bigBlind: 1.5 } },
      { street: "deal" },
      { buttonIndex: -1 },
      { pot: Infinity },
      { currentBet: -1 },
      { communityCards: [{ suit: "clubs", rank: 15 }] },
      { communityCards: [{ suit: "stars", rank: 2 }] },
      { seats: [{ ...first, holeCards: [null, null] }, second] },
      { seats: [{ ...first, isAllIn: 0 }, second] },
      { sidePots: [{ amount: 20, eligibleSeatIds: [false] }] },
      { log: [{ street: "turn", actorId: "A" }] },
      { result: {} },
    ]) {
      expect(parseHostToClientMessage({ ...table, view: { ...view, ...change } })).toBeNull();
    }
    for (const change of [{ canCheck: 1 }, { callAmount: -1 }, { minBetTo: NaN }]) {
      const incoming = { ...table, legalActions: { ...legalActions, ...change } };
      expect(parseHostToClientMessage(incoming)).toBeNull();
    }
  });

  it("round trips a showdown and validates nested hands, actions and payouts", () => {
    const raised = applyAction(state, { type: "all-in" });
    const settled = applyAction(raised, { type: "call" });
    const final = {
      ...table,
      actionSeq: 2,
      view: projectTableView(settled, null),
      legalActions: getLegalActions(settled),
      statusMessage: null,
    };
    expect(parseHostToClientMessage(serializeP2pMessage(final))).toStrictEqual(final);

    const { result, log } = final.view;
    const summary = result?.showdowns[0];
    if (result === null || summary === undefined) {
      throw new Error("Expected an evaluated showdown.");
    }

    const [pot] = result.potBreakdown;
    for (const change of [
      { payouts: { A: -1 } },
      { potBreakdown: [{ ...pot, shares: { A: "100" } }] },
      { winners: [null] },
    ]) {
      const altered = { ...final.view, result: { ...result, ...change } };
      expect(parseHostToClientMessage({ ...final, view: altered })).toBeNull();
    }
    for (const change of [
      { category: "unknown" },
      { score: NaN },
      { bestCards: summary.hand.bestCards.slice(1) },
      { tiebreakers: [0] },
    ]) {
      const showdowns = [{ ...summary, hand: { ...summary.hand, ...change } }];
      const altered = { ...final.view, result: { ...result, showdowns } };
      expect(parseHostToClientMessage({ ...final, view: altered })).toBeNull();
    }
    const altered = { ...final.view, log: [{ ...log[0], action: { type: "skip" } }] };
    expect(parseHostToClientMessage({ ...final, view: altered })).toBeNull();
  });
});
