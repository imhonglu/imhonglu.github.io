// cspell:words holdem preflop
import { setImmediate } from "node:timers/promises";

import { assert, describe, expect, it, onTestFinished, vi } from "vitest";

import { MockP2pHub } from "../testing/mock-p2p-hub.ts";
import type { PlayerAction } from "../types/game.ts";
import type { HoldemEvent, HoldemObserver } from "../types/observability.ts";
import type { ClientToHostMessage } from "../types/p2p-protocol.ts";
import type { P2pTransport } from "../types/p2p-transport.ts";
import { GuestMatchSession } from "./guest-match-session.ts";
import { HostMatchSession } from "./host-match-session.ts";
import type { HostSessionOptions, HostSessionSnapshot } from "./host-match-session.ts";
import { parseHostToClientMessage } from "./parse-host-to-client-message.ts";
import { serializeP2pMessage } from "./serialize-p2p-message.ts";

/** 디코더가 예상 밖의 필드를 버리므로 전송 원문도 검사합니다. */
function expectPrivateTraffic(hub: MockP2pHub, events: readonly HoldemEvent[]) {
  expect(hub.broadcasts.filter((raw) => /"type"\s*:\s*"table-state"/.test(raw))).toEqual([]);
  expect(hub.broadcasts.filter((raw) => /"deck"\s*:/.test(raw))).toEqual([]);
  for (const { from, to, payload } of hub.packets) {
    expect(payload).not.toMatch(/"deck"\s*:/);
    if (from !== "host") {
      continue;
    }
    const raw: unknown = JSON.parse(payload);
    const message = parseHostToClientMessage(payload);
    expect(message).not.toBeNull();
    expect(raw).toEqual(message);
    if (message?.type !== "table-state") {
      continue;
    }
    const { view } = message;
    expect(view.viewerSeatId).toBe(to);
    expect(view.seats.find(({ id }) => id === to)?.kind).toBe("human");
    expect(message.legalActions.canCheck || message.legalActions.canFold).toBe(
      view.actingSeatId === to,
    );
    for (const seat of view.seats) {
      if (seat.id === to || (view.result?.reason === "showdown" && seat.hasFolded === false)) {
        continue;
      }
      expect(seat.holeCards).toBeNull();
    }
  }
  for (const event of events) {
    expect(event).toMatchObject({ scope: "host", roomCode: hub.roomCode, timestamp: 42 });
    const json = JSON.stringify(event);
    expect(json).not.toContain('"deck"');
    expect(json).not.toContain('"holeCards"');
  }
}

/** 동기적으로 응답하는 피어와 카드 값 순으로 정렬한 덱을 사용해 실제 통신 프로토콜로 테스트합니다. */
function openRoom(
  options: Pick<HostSessionOptions, "config" | "botDelayMs" | "speed" | "onEvent" | "rng"> = {},
) {
  const hub = new MockP2pHub("TEST");
  const transport = hub.connect("host");
  const guests: P2pTransport[] = [];
  onTestFinished(async () => {
    await Promise.all(guests.map((guest) => guest.leave()));
  });
  const events: HoldemEvent[] = [];
  const updates: HostSessionSnapshot[] = [];
  const session = new HostMatchSession({
    transport,
    hostName: "  Host  ",
    now: () => 42,
    rng: () => 0.99,
    onUpdate: (snapshot) => updates.push(snapshot),
    ...options,
    onEvent: (event) => {
      events.push(event);
      options.onEvent?.(event);
    },
  });
  onTestFinished(async () => {
    await session.close();
    expectPrivateTraffic(hub, events);
  });

  function join(id: string) {
    const guest = hub.connect(id);
    guests.push(guest);
    guest.onPeerJoin(() => undefined);
    return guest;
  }

  function send(id: string, message: ClientToHostMessage) {
    hub.send(id, "host", serializeP2pMessage(message));
  }

  function received(id: string) {
    return hub.packets
      .filter(({ from, to }) => from === "host" && to === id)
      .map(({ payload }) => parseHostToClientMessage(payload));
  }

  return { session, hub, transport, events, updates, join, send, received };
}

/** 세 번째 좌석의 참가자가 떠난 뒤 게스트가 두 번째 핸드에서 올인해 승리합니다. */
function finishMatch() {
  const room = openRoom({ config: { startingStack: 100 }, rng: () => 0.25 });
  const { session, join, hub, send } = room;
  join("a");
  join("b");
  session.startMatch();
  session.submitAction({ type: "fold" });
  hub.disconnect("b");
  expect(session.nextHand()).toBe(true);
  send("a", { type: "action", handNumber: 2, actionSeq: 4, action: { type: "all-in" } });
  expect(session.submitAction({ type: "call" })).toBe(true);
  expect(session.getSnapshot().view?.matchWinnerId).toBe("a");
  return room;
}

function expectRematchRejected({ session, events, updates, hub }: ReturnType<typeof openRoom>) {
  const before = session.getSnapshot();
  const counts = [events.length, updates.length, hub.packets.length];
  expect(session.rematch()).toBe(false);
  expect(session.getSnapshot()).toEqual(before);
  expect([events.length, updates.length, hub.packets.length]).toEqual(counts);
}

/** 봇의 행동 시점을 검증할 수 있도록 시간을 제어하며 헤즈업 경기를 시작합니다. */
function startBotMatch(speed?: HostSessionOptions["speed"]) {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const room = openRoom({ speed });
  room.session.addBot();
  room.session.startMatch();
  return room;
}

describe("HostMatchSession", () => {
  it("renames guests and deals private views through showdown and the next hand", async () => {
    const { session, join, send, received, updates, events } = openRoom();
    expect(updates).toEqual([session.getSnapshot()]);
    expect(session.startMatch()).toBe(false);
    join("a");
    join("b");
    expect(session.getSnapshot()).toMatchObject({
      roomCode: "TEST",
      selfPeerId: "host",
      lobby: {
        status: "waiting",
        hostPeerId: "host",
        seats: [
          { id: "host", name: "Host", isHost: true },
          { id: "a", name: "Guest", isHost: false },
          { id: "b", name: "Guest", isHost: false },
        ],
      },
      view: null,
      legalActions: null,
      error: null,
    });

    session.setHostName("  New   Host ");
    send("a", { type: "hello", name: "  Alice   Smith " });
    send("b", { type: "hello", name: "Bob" });
    const { lobby } = session.getSnapshot();
    expect(lobby.seats.map(({ name }) => name)).toEqual(["New Host", "Alice Smith", "Bob"]);
    for (const id of ["a", "b"]) {
      expect(received(id).at(-1)).toEqual({ type: "lobby", lobby });
    }
    expect(events).toMatchObject([
      { type: "peer-joined", peerId: "a" },
      { type: "peer-joined", peerId: "b" },
    ]);

    expect(session.startMatch()).toBe(true);
    expect(session.startMatch()).toBe(false);
    expect(session.nextHand()).toBe(false);
    expect(session.getSnapshot()).toMatchObject({
      lobby: { status: "playing" },
      view: { viewerSeatId: "host", actingSeatId: "host", handNumber: 1 },
      legalActions: { callAmount: 20 },
    });
    expect(events.at(-1)).toMatchObject({ type: "match-started", handNumber: 1, seatCount: 3 });
    expect(session.submitAction({ type: "call" })).toBe(true);
    expect(received("a").at(-1)).toMatchObject({
      type: "table-state",
      legalActions: { callAmount: 10 },
      view: {
        seats: [
          { holeCards: null },
          { holeCards: [{ rank: 2 }, { rank: 5 }] },
          { holeCards: null },
        ],
      },
    });
    send("a", { type: "action", handNumber: 1, actionSeq: 2, action: { type: "call" } });
    function check(id: string) {
      const message = received(id).at(-1);
      assert(message?.type === "table-state");
      send(id, {
        type: "action",
        handNumber: 1,
        actionSeq: message.actionSeq,
        action: { type: "check" },
      });
    }
    check("b");
    for (const street of ["flop", "turn", "river"]) {
      expect(session.getSnapshot().view?.street).toBe(street);
      check("a");
      check("b");
      expect(session.submitAction({ type: "check" })).toBe(true);
    }

    const result = session.getSnapshot().view?.result;
    expect(result).toMatchObject({ reason: "showdown", potAwarded: 60 });
    for (const id of ["a", "b"]) {
      expect(received(id).at(-1)).toMatchObject({ type: "table-state", view: { result } });
    }
    const actions = events.filter(({ type }) => type === "action-applied");
    expect(actions).toHaveLength(12);
    expect(actions.slice(0, 3)).toMatchObject([
      { seatId: "host", handNumber: 1, actionType: "call" },
      { seatId: "a", handNumber: 1, actionType: "call" },
      { seatId: "b", handNumber: 1, actionType: "check" },
    ]);
    expect(events.filter(({ type }) => type === "hand-settled")).toMatchObject([
      { handNumber: 1, reason: "showdown", potAwarded: 60, winners: ["a", "b", "host"] },
    ]);
    expect(session.nextHand()).toBe(true);
    expect(updates.at(-1)).toEqual(session.getSnapshot());
    for (const id of ["a", "b"]) {
      const tables = received(id).filter((message) => message?.type === "table-state");
      expect(tables).toHaveLength(14);
      expect(tables.at(-1)).toMatchObject({
        actionSeq: 14,
        view: { handNumber: 2, viewerSeatId: id, result: null, log: [] },
      });
    }
    await session.close();
  });

  it("rejects a rematch in the lobby and during play", () => {
    const room = openRoom();
    room.join("a");
    expectRematchRejected(room);
    expect(room.session.startMatch()).toBe(true);
    expectRematchRejected(room);
  });

  it("rejects a rematch when only the host remains after settlement", () => {
    const room = openRoom();
    room.join("a");
    room.session.startMatch();
    room.hub.disconnect("a");
    expect(room.session.getSnapshot().view?.matchWinnerId).toBe("host");
    expectRematchRejected(room);
  });

  it("rejects a rematch after closing a finished match", async () => {
    const room = finishMatch();
    await room.session.close();
    expect(room.session.getSnapshot().lobby.seats).toHaveLength(2);
    expectRematchRejected(room);
  });

  it("deals again with fresh stacks for connected seats and advances the guest action sequence", () => {
    const { session, events, updates, received } = finishMatch();
    expect(received("a").at(-1)).toMatchObject({ type: "table-state", actionSeq: 6 });
    const eventCount = events.length;

    expect(session.rematch()).toBe(true);
    expect(events.slice(eventCount)).toMatchObject([
      { type: "match-started", handNumber: 1, seatCount: 2 },
    ]);
    const view = {
      handNumber: 1,
      matchWinnerId: null,
      result: null,
      seats: [
        { id: "host", stack: 90, totalBet: 10 },
        { id: "a", stack: 80, totalBet: 20 },
      ],
    };
    expect(updates.at(-1)).toMatchObject({ view, statusMessage: null });
    expect(received("a").at(-1)).toMatchObject({ type: "table-state", actionSeq: 7, view });
  });

  it("delivers the same main pot and side pot after three unequal all-ins", () => {
    const { session, join, send, received } = openRoom();
    join("a");
    join("b");
    session.startMatch();
    session.submitAction({ type: "fold" });
    send("a", { type: "action", handNumber: 1, actionSeq: 2, action: { type: "fold" } });
    expect(session.getSnapshot().view?.seats.map(({ stack }) => stack)).toEqual([1000, 990, 1010]);

    expect(session.nextHand()).toBe(true);
    send("a", { type: "action", handNumber: 2, actionSeq: 4, action: { type: "all-in" } });
    send("b", { type: "action", handNumber: 2, actionSeq: 5, action: { type: "all-in" } });
    expect(session.submitAction({ type: "all-in" })).toBe(true);
    const result = session.getSnapshot().view?.result;
    expect(result).toMatchObject({
      reason: "showdown",
      potAwarded: 2990,
      potBreakdown: [
        { potIndex: 0, amount: 2970, shares: { host: 990, a: 990, b: 990 } },
        { potIndex: 1, amount: 20, shares: { host: 10, b: 10 } },
      ],
    });
    for (const id of ["a", "b"]) {
      const message = received(id).at(-1);
      expect(message?.type === "table-state" && message.view.result?.potBreakdown).toEqual(
        result?.potBreakdown,
      );
    }
  });

  it("drops malformed input and rejects wrong turns, unknown peers and stale hands", () => {
    const { session, join, hub, events, updates, send, received } = openRoom();
    join("a");
    session.startMatch();
    const initial = session.getSnapshot();
    hub.send("a", "host", "{");
    expect(events.at(-1)).toMatchObject({
      type: "message-dropped",
      peerId: "a",
      reason: "Malformed client message.",
    });
    for (const id of ["a", "unknown"]) {
      send(id, { type: "action", handNumber: 1, actionSeq: 1, action: { type: "call" } });
      expect(received(id).at(-1)).toMatchObject({ type: "notice", code: "not-your-turn" });
      expect(events.at(-1)).toMatchObject({
        type: "action-rejected",
        handNumber: 1,
        seatId: id,
        code: "not-your-turn",
        reason: "It is not your turn in this hand.",
      });
    }
    expect(session.getSnapshot()).toEqual(initial);
    expect(session.submitAction({ type: "fold" })).toBe(true);
    expect(session.nextHand()).toBe(true);
    const pending = session.getSnapshot();
    expect(pending.view?.actingSeatId).toBe("a");
    const count = updates.length;
    send("a", { type: "action", handNumber: 1, actionSeq: 3, action: { type: "call" } });
    expect(received("a").at(-1)).toMatchObject({ type: "notice", code: "not-your-turn" });
    expect(events.at(-1)).toMatchObject({
      type: "action-rejected",
      handNumber: 1,
      seatId: "a",
      code: "not-your-turn",
    });
    expect(session.getSnapshot()).toEqual(pending);
    expect(updates).toHaveLength(count);
  });

  it("blocks a duplicate preflop check and rejects a replay on the guest's flop turn", () => {
    const { session, hub, events, updates, send, received } = openRoom();
    const guest = new GuestMatchSession({
      transport: hub.connect("guest"),
      playerName: "Guest",
      onUpdate: () => undefined,
    });
    onTestFinished(() => guest.close());
    session.startMatch();
    expect(session.submitAction({ type: "call" })).toBe(true);
    const count = updates.length;
    hub.pauseDelivery();
    expect(guest.submitAction({ type: "check" })).toBe(true);
    expect(guest.submitAction({ type: "check" })).toBe(false);
    send("guest", { type: "action", handNumber: 1, actionSeq: 2, action: { type: "check" } });
    hub.resumeDelivery();

    expect(updates).toHaveLength(count + 1);
    expect(session.getSnapshot().view).toMatchObject({
      street: "flop",
      actingSeatId: "guest",
      log: [{ actorId: "host" }, { actorId: "guest", street: "preflop" }],
    });
    expect(received("guest").slice(-2)).toMatchObject([
      { type: "table-state", actionSeq: 3 },
      { type: "notice", code: "not-your-turn" },
    ]);
    expect(events.slice(-2)).toMatchObject([
      { type: "action-applied", seatId: "guest", actionType: "check" },
      { type: "action-rejected", seatId: "guest", code: "not-your-turn" },
    ]);
    expect(guest.submitAction({ type: "check" })).toBe(true);
    expect(session.getSnapshot().view?.actingSeatId).toBe("host");
  });

  it("publishes the applied fold without reading the original action twice", () => {
    const { session, join, received, updates, events } = openRoom();
    join("a");
    expect(session.startMatch()).toBe(true);
    let reads = 0;
    const action = {
      get type(): "fold" {
        if (++reads > 1) {
          throw new Error("Action read twice");
        }
        return "fold";
      },
    };

    expect(session.submitAction(action)).toBe(true);
    expect(reads).toBe(1);
    const view = {
      log: [{ actorId: "host", action: { type: "fold" } }],
      result: { reason: "fold" },
    };
    expect(session.getSnapshot().view).toMatchObject(view);
    expect(updates.at(-1)?.view).toMatchObject(view);
    expect(received("a").at(-1)).toMatchObject({ type: "table-state", actionSeq: 2, view });
    expect(events).toContainEqual(
      expect.objectContaining({ type: "action-applied", seatId: "host", actionType: "fold" }),
    );
  });

  it("preserves the engine error and the pending decision for illegal raises", () => {
    const { session, join, events, send, received, updates } = openRoom();
    join("a");
    session.startMatch();
    const action = { type: "raise", amount: 21 } satisfies PlayerAction;
    const reason = "Illegal action or target amount.";
    const initial = session.getSnapshot();
    expect(session.submitAction(action)).toBe(false);
    expect(session.getSnapshot()).toEqual(initial);
    expect(events.at(-1)).toMatchObject({
      type: "action-rejected",
      seatId: "host",
      handNumber: 1,
      code: "illegal-action",
      reason,
    });
    expect(session.submitAction({ type: "call" })).toBe(true);
    const pending = session.getSnapshot();
    const count = updates.length;
    send("a", { type: "action", handNumber: 1, actionSeq: 2, action });
    expect(received("a").at(-1)).toEqual({
      type: "notice",
      code: "illegal-action",
      message: reason,
    });
    expect(events.at(-1)).toMatchObject({
      type: "action-rejected",
      seatId: "a",
      handNumber: 1,
      code: "illegal-action",
      reason,
    });
    expect(session.getSnapshot()).toEqual(pending);
    expect(updates).toHaveLength(count);
  });

  it("rejects a seventh seat and late arrivals and resyncs only the returning guest", () => {
    const { session, join, events, hub, send, received } = openRoom();
    for (const id of ["a", "b", "c", "d", "e", "extra"]) {
      join(id);
    }
    expect(session.getSnapshot().lobby.seats).toHaveLength(6);
    expect(session.addBot()).toBe(false);
    expect(received("extra")).toMatchObject([{ type: "notice", code: "room-full" }]);
    hub.disconnect("e");
    expect(session.startMatch()).toBe(true);
    join("late");
    expect(received("late")).toMatchObject([{ type: "notice", code: "match-in-progress" }]);
    expect(events.filter(({ type }) => type === "peer-rejected")).toMatchObject([
      { peerId: "extra", code: "room-full", reason: "The room is full." },
      { peerId: "late", code: "match-in-progress", reason: "A match is already in progress." },
    ]);

    const before = session.getSnapshot();
    const start = hub.packets.length;
    send("a", { type: "hello", name: "Changed" });
    expect(session.getSnapshot()).toEqual(before);
    expect(hub.packets.slice(start).filter(({ from }) => from === "host")).toMatchObject([
      { to: "a" },
    ]);
    expect(received("a").at(-1)).toMatchObject({
      type: "table-state",
      actionSeq: 1,
      view: { viewerSeatId: "a", handNumber: 1 },
    });
  });

  it("publishes both departure messages until the next action", () => {
    const { session, join, send, hub, received } = openRoom();
    join("a");
    join("b");
    send("a", { type: "hello", name: "Alice" });
    session.startMatch();
    expect(session.submitAction({ type: "call" })).toBe(true);
    hub.disconnect("a");

    const departure = {
      tableStatus: { code: "seat-left", seatName: "Alice" },
      statusMessage: "Alice left the table.",
    };
    expect(session.getSnapshot()).toMatchObject(departure);
    expect(received("b").at(-1)).toMatchObject({ type: "table-state", ...departure });

    send("b", { type: "action", handNumber: 1, actionSeq: 3, action: { type: "check" } });
    expect(session.getSnapshot()).toMatchObject({ tableStatus: null, statusMessage: null });
    expect(received("b").at(-1)).toMatchObject({
      type: "table-state",
      tableStatus: null,
      statusMessage: null,
    });
  });

  it("clears the departure when starting the next hand", () => {
    const { session, join, hub, received } = openRoom();
    join("a");
    join("b");
    session.startMatch();
    expect(session.submitAction({ type: "fold" })).toBe(true);
    hub.disconnect("a");
    expect(session.getSnapshot().tableStatus).toEqual({ code: "seat-left", seatName: "Guest" });

    expect(session.nextHand()).toBe(true);
    expect(session.getSnapshot()).toMatchObject({ tableStatus: null, statusMessage: null });
    expect(received("b").at(-1)).toMatchObject({
      type: "table-state",
      tableStatus: null,
      statusMessage: null,
    });
  });

  it("정산 후 한 명이 나가고 바로 재경기를 시작하면 호스트와 남은 게스트의 퇴장 안내를 지운다", () => {
    const { session, hub, join } = openRoom({ config: { startingStack: 20 }, rng: () => 0.25 });
    const guest = new GuestMatchSession({
      transport: hub.connect("a"),
      playerName: "Alice",
      onUpdate: () => undefined,
    });
    onTestFinished(() => guest.close());
    join("b");
    expect(session.startMatch()).toBe(true);
    expect(session.submitAction({ type: "call" })).toBe(true);
    expect(guest.submitAction({ type: "call" })).toBe(true);
    expect(session.getSnapshot().view?.result?.reason).toBe("showdown");

    hub.disconnect("b");
    for (const peer of [session, guest]) {
      expect(peer.getSnapshot()).toMatchObject({
        tableStatus: { code: "seat-left", seatName: "Guest" },
        statusMessage: "Guest left the table.",
      });
    }

    expect(session.rematch()).toBe(true);
    for (const peer of [session, guest]) {
      expect(peer.getSnapshot()).toMatchObject({
        view: { handNumber: 1, result: null },
        tableStatus: null,
        statusMessage: null,
      });
    }
  });

  it("forfeits a departing player, advances the turn and settles only once", () => {
    const { session, join, hub, events, received } = openRoom();
    join("a");
    join("b");
    session.startMatch();
    session.submitAction({ type: "call" });
    const count = received("a").length;
    hub.disconnect("a");
    expect(events.slice(-2)).toMatchObject([
      { type: "peer-left", peerId: "a" },
      { type: "seat-forfeited", seatId: "a", handNumber: 1 },
    ]);
    expect(received("a")).toHaveLength(count);
    expect(received("b").at(-1)).toMatchObject({
      type: "table-state",
      actionSeq: 3,
      view: {
        actingSeatId: "b",
        seats: [{ id: "host" }, { id: "a", hasFolded: true, isSittingOut: true }, { id: "b" }],
        log: [{ actorId: "host" }, { actorId: "a", action: { type: "fold" } }],
      },
      legalActions: { canCheck: true },
    });
    hub.disconnect("b");
    expect(session.getSnapshot().view?.matchWinnerId).toBe("host");
    expect(events.filter(({ type }) => type === "hand-settled")).toMatchObject([
      { handNumber: 1, reason: "fold", potAwarded: 50, winners: ["host"] },
    ]);
    expect(session.nextHand()).toBe(false);
    expect(session.getSnapshot().tableStatus).toEqual({ code: "seat-left", seatName: "Guest" });
    expect(session.returnToLobby()).toBe(true);
    expect(session.getSnapshot()).toMatchObject({ tableStatus: null, statusMessage: null });
    expect(session.getSnapshot().lobby.seats).toMatchObject([{ id: "host" }]);
  });

  it("reports a blind-only showdown once even if a guest subsequently leaves", () => {
    const { session, join, hub, events } = openRoom({ config: { startingStack: 10 } });
    join("a");
    session.startMatch();
    expect(session.getSnapshot().view?.result?.reason).toBe("showdown");
    hub.disconnect("a");
    expect(events.map(({ type }) => type)).toEqual([
      "peer-joined",
      "match-started",
      "hand-settled",
      "peer-left",
    ]);
    expect(session.nextHand()).toBe(false);
  });

  it("keeps publishing views and scheduling bots when match observers throw", async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { session, join, received, updates, events } = openRoom({
      botDelayMs: 10,
      onEvent: ({ type }) => {
        if (type === "match-started" || type === "action-applied" || type === "bot-acted") {
          throw new Error("Observer unavailable");
        }
      },
    });
    session.addBot();
    join("a");
    expect(session.startMatch()).toBe(true);
    expect(updates.at(-1)?.view?.actingSeatId).toBe("host");
    expect(session.submitAction({ type: "call" })).toBe(true);
    expect(received("a").at(-1)).toMatchObject({ view: { actingSeatId: "bot-1" } });
    await vi.advanceTimersByTimeAsync(10);
    expect(events.at(-1)?.type).toBe("bot-acted");
    expect(updates.at(-1)?.view?.actingSeatId).toBe("a");
    expect(received("a").at(-1)).toMatchObject({ view: { actingSeatId: "a" } });
  });

  it("runs one bot after the delay and cancels its next turn on return to the lobby", async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { session, events, send, received } = openRoom({ botDelayMs: 350 });
    expect(session.addBot()).toBe(true);
    expect(session.addBot()).toBe(true);
    expect(session.removeBot("host")).toBe(false);
    expect(session.removeBot("bot-1")).toBe(true);
    expect(session.getSnapshot().lobby.seats).toMatchObject([{ id: "host" }, { id: "bot-2" }]);
    expect(session.removeBot()).toBe(true);
    expect(session.removeBot()).toBe(false);
    session.addBot();
    session.startMatch();
    expect(session.removeBot()).toBe(false);
    expect(session.addBot()).toBe(false);
    expect(session.submitAction({ type: "all-in" })).toBe(true);
    send("bot-1", { type: "action", handNumber: 1, actionSeq: 2, action: { type: "call" } });
    expect(received("bot-1")).toMatchObject([{ type: "notice", code: "not-your-turn" }]);
    await vi.advanceTimersByTimeAsync(349);
    expect(session.getSnapshot().view?.actingSeatId).toBe("bot-1");
    await vi.advanceTimersByTimeAsync(1);
    expect(events.slice(-2)).toMatchObject([
      { type: "bot-acted", handNumber: 1, seatId: "bot-1", actionType: "fold" },
      { type: "hand-settled", handNumber: 1, reason: "fold", winners: ["host"] },
    ]);
    expect(session.nextHand()).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    expect(session.returnToLobby()).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(350);
    expect(events.filter(({ type }) => type === "bot-acted")).toHaveLength(1);
    expect(session.getSnapshot()).toMatchObject({
      lobby: { status: "waiting" },
      view: null,
      legalActions: null,
    });
  });

  it.each<{ speed: HostSessionOptions["speed"]; openingMs: number; flopMs: number }>([
    { speed: undefined, openingMs: 950, flopMs: 1243 },
    { speed: "fast", openingMs: 469, flopMs: 595 },
  ])(
    "waits $openingMs ms before the flop and $flopMs ms on the flop",
    async ({ speed, openingMs, flopMs }) => {
      const { session } = startBotMatch(speed);
      expect(session.submitAction({ type: "call" })).toBe(true);

      await vi.advanceTimersByTimeAsync(openingMs - 1);
      expect(session.getSnapshot().view?.street).toBe("preflop");
      await vi.advanceTimersByTimeAsync(1);
      expect(session.getSnapshot().view?.street).toBe("flop");
      await vi.advanceTimersByTimeAsync(flopMs - 1);
      expect(session.getSnapshot().view?.actingSeatId).toBe("bot-1");
      await vi.advanceTimersByTimeAsync(1);
      expect(session.getSnapshot().view?.actingSeatId).toBe("host");
    },
  );

  it("keeps one bot timer across a speed change and advances the sequence when a guest leaves", async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { session, join, hub, events, received } = openRoom();
    join("a");
    join("b");
    expect(session.addBot()).toBe(true);
    expect(session.startMatch()).toBe(true);
    expect(session.getSnapshot().view?.actingSeatId).toBe("bot-1");
    expect(vi.getTimerCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(100);
    session.setSpeed("fast");
    expect(vi.getTimerCount()).toBe(1);
    expect(received("b").at(-1)).toMatchObject({ type: "table-state", actionSeq: 1 });

    await vi.advanceTimersByTimeAsync(100);
    hub.disconnect("a");
    expect(vi.getTimerCount()).toBe(1);
    expect(received("b").at(-1)).toMatchObject({
      type: "table-state",
      actionSeq: 2,
      view: { actingSeatId: "bot-1" },
    });

    await vi.advanceTimersByTimeAsync(468);
    expect(events.at(-1)).toMatchObject({ type: "seat-forfeited", seatId: "a" });
    await vi.advanceTimersByTimeAsync(1);
    expect(events.at(-1)).toMatchObject({ type: "bot-acted", seatId: "bot-1" });
    expect(events.filter(({ type }) => type === "action-rejected")).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
    expect(received("b").filter((message) => message?.type === "table-state")).toMatchObject([
      { actionSeq: 1, view: { actingSeatId: "bot-1" } },
      { actionSeq: 2, view: { actingSeatId: "bot-1" } },
      { actionSeq: 3, view: { actingSeatId: "host" } },
    ]);
  });

  it("keeps the street beat when switching to fast as the flop opens", async () => {
    const { session } = startBotMatch();
    expect(session.submitAction({ type: "call" })).toBe(true);
    await vi.advanceTimersByTimeAsync(950);
    expect(session.getSnapshot().view).toMatchObject({ street: "flop", actingSeatId: "bot-1" });

    session.setSpeed("fast");
    await vi.advanceTimersByTimeAsync(594);
    expect(session.getSnapshot().view?.actingSeatId).toBe("bot-1");
    await vi.advanceTimersByTimeAsync(1);
    expect(session.getSnapshot().view?.actingSeatId).toBe("host");
  });

  it("reschedules a pending bot without publishing the same table again", async () => {
    const { session, updates } = startBotMatch();
    expect(session.submitAction({ type: "all-in" })).toBe(true);
    const count = updates.length;
    await vi.advanceTimersByTimeAsync(100);
    session.setSpeed("fast");
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(625);
    expect(updates).toHaveLength(count);
    await vi.advanceTimersByTimeAsync(1);
    expect(session.getSnapshot().view?.result?.reason).toBe("fold");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("retains the transport error locally and publishes only its public fields", () => {
    const { session, hub, updates, events } = openRoom();
    const error = {
      code: "timeout",
      message: "No response",
      peerId: "a",
      cause: { deck: [], holeCards: [] },
    };
    hub.fail("host", error);
    expect(session.getSnapshot().error).toBe(error);
    expect(updates.at(-1)?.error).toBe(error);
    expect(events.at(-1)).toEqual({
      type: "transport-error",
      scope: "host",
      timestamp: 42,
      roomCode: "TEST",
      peerId: "a",
      code: "timeout",
      message: "No response",
    });
    hub.fail("host");
    expect(events.at(-1)).toMatchObject({ type: "transport-error", code: "offline" });
    expect(events.at(-1)).not.toHaveProperty("peerId");
  });

  it("unsubscribes, cancels bot play and sends final notices before leaving once", async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { session, hub, join, events, received, send } = openRoom({ botDelayMs: 10 });
    join("a");
    join("b");
    session.addBot();
    session.startMatch();
    expect(vi.getTimerCount()).toBe(1);
    const before = session.getSnapshot();
    const closing = session.close();
    session.setSpeed("fast");
    expect(session.close()).toBe(closing);
    expect(vi.getTimerCount()).toBe(0);
    send("a", { type: "hello", name: "Late" });
    hub.fail("host");
    expect(session.returnToLobby()).toBe(false);
    await closing;
    await session.close();
    await vi.advanceTimersByTimeAsync(10);
    expect(session.getSnapshot()).toEqual(before);
    expect(events.map(({ type }) => type)).toEqual([
      "peer-joined",
      "peer-joined",
      "match-started",
      "session-closed",
    ]);
    for (const id of ["a", "b"]) {
      const notices = received(id).filter((message) => message?.type === "notice");
      expect(notices).toMatchObject([{ code: "host-closed" }]);
    }
    expect(hub.departures).toEqual(["host"]);
  });

  it("ignores a late lobby send failure after peer replay aborts construction", async () => {
    const hub = new MockP2pHub();
    const transport = hub.connect("host");
    onTestFinished(transport.leave);
    const lobby = Promise.withResolvers<void>();
    onTestFinished(() => lobby.resolve());
    const sendTo = vi.fn<P2pTransport["sendTo"]>(() => lobby.promise);
    const onUpdate = vi.fn<HostSessionOptions["onUpdate"]>();
    const onEvent = vi.fn<HoldemObserver>();
    const failure = new Error("Replay failed");
    const create = () =>
      new HostMatchSession({
        transport: {
          ...transport,
          sendTo,
          onPeerJoin: (handler) => {
            handler("guest");
            throw failure;
          },
        },
        hostName: "Host",
        onUpdate,
        onEvent,
      });

    expect(create).toThrow(failure);
    expect(sendTo).toHaveBeenCalledTimes(1);
    const count = onUpdate.mock.calls.length;
    lobby.reject(new Error("Lobby failed"));
    await setImmediate();
    expect(onUpdate).toHaveBeenCalledTimes(count);
    expect(onEvent.mock.calls.map(([event]) => event.type)).toEqual(["peer-joined"]);
    expect(hub.departures).toEqual([]);
  });

  it("preserves the initial observer error ahead of subscription rollback errors", () => {
    const hub = new MockP2pHub();
    const transport = hub.connect("host");
    onTestFinished(transport.leave);
    const initial = new Error("Cannot report arrival");
    const rollback = new Error("Cannot stop messages");
    const stopErrors = vi.fn<() => void>();
    const create = () =>
      new HostMatchSession({
        transport: {
          ...transport,
          onError: () => stopErrors,
          onMessage: () => () => {
            throw rollback;
          },
          onPeerJoin: (handler) => {
            handler("guest");
            return () => undefined;
          },
        },
        hostName: "Host",
        onUpdate: () => undefined,
        onEvent: () => {
          throw initial;
        },
      });
    expect(create).toThrow(expect.objectContaining({ errors: [initial, rollback] }));
    expect(stopErrors).toHaveBeenCalledTimes(1);
    expect(hub.departures).toEqual([]);
  });

  it("finishes all cleanup once after the first unsubscribe fails and collects errors in order", async () => {
    const hub = new MockP2pHub();
    const transport = hub.connect("host");
    onTestFinished(transport.leave);
    const unsubscribeError = new Error("Cannot stop joins");
    const leaveError = new Error("Cannot leave");
    const observerError = new Error("Cannot report closure");
    const steps: string[] = [];
    const session = new HostMatchSession({
      transport: {
        ...transport,
        onPeerJoin: () => () => {
          steps.push("joins");
          throw unsubscribeError;
        },
        onMessage: () => () => steps.push("messages"),
        onPeerLeave: () => () => steps.push("leaves"),
        onError: () => () => steps.push("errors"),
        leave: async () => {
          steps.push("leave");
          throw leaveError;
        },
      },
      hostName: "Host",
      onUpdate: () => undefined,
      onEvent: (event) => {
        if (event.type === "session-closed") {
          steps.push(event.type);
          throw observerError;
        }
      },
    });

    const closing = session.close();
    expect(session.close()).toBe(closing);
    await expect(closing).rejects.toBeInstanceOf(AggregateError);
    await expect(closing).rejects.toHaveProperty("errors", [
      unsubscribeError,
      leaveError,
      observerError,
    ]);
    expect(session.close()).toBe(closing);
    expect(steps).toEqual(["joins", "messages", "leaves", "errors", "leave", "session-closed"]);
  });

  it("drains ordinary sends before the final notice and ignores late failures", async () => {
    const { session, hub, transport, join, events, updates, received } = openRoom();
    const lobby = Promise.withResolvers<void>();
    const table = Promise.withResolvers<void>();
    const sending = vi
      .spyOn(transport, "sendTo")
      .mockReturnValueOnce(lobby.promise)
      .mockImplementationOnce(() => {
        void session.close();
        return table.promise;
      });
    onTestFinished(() => {
      sending.mockRestore();
    });
    join("a");
    session.startMatch();
    const count = updates.length;
    const closing = session.close();
    try {
      expect(session.returnToLobby()).toBe(false);
      lobby.reject(new Error("Lobby failed"));
      await setImmediate();
      expect(sending).toHaveBeenCalledTimes(2);
      expect(hub.departures).toEqual([]);
    } finally {
      lobby.resolve();
      table.resolve();
      await closing;
    }
    expect(hub.departures).toEqual(["host"]);
    expect(received("a")).toMatchObject([{ type: "notice", code: "host-closed" }]);
    expect(session.getSnapshot().error).toBeNull();
    expect(updates).toHaveLength(count);
    expect(events.map(({ type }) => type)).toEqual([
      "peer-joined",
      "match-started",
      "session-closed",
    ]);
  });

  it("waits for the remaining guest when one close notice fails", async () => {
    const { session, hub, transport, join, events, received } = openRoom();
    join("a");
    const guest = join("b");
    const send = vi.spyOn(transport, "sendTo");
    onTestFinished(() => {
      send.mockRestore();
    });
    const pending = Promise.withResolvers<void>();
    const delivered = Promise.withResolvers<void>();
    guest.onMessage(() => delivered.resolve());
    send.mockRejectedValueOnce(new Error("Lost peer")).mockImplementationOnce((id, payload) => {
      hub.send("host", id, payload);
      return pending.promise;
    });
    const closing = session.close();
    try {
      await delivered.promise;
      expect(hub.departures).toEqual([]);
    } finally {
      pending.resolve();
      await closing;
    }
    expect(hub.departures).toEqual(["host"]);
    expect(received("b").at(-1)).toMatchObject({ type: "notice", code: "host-closed" });
    expect(events.slice(-2)).toMatchObject([
      { type: "transport-error", code: "send-failed", message: "Lost peer", peerId: "a" },
      { type: "session-closed" },
    ]);
  });

  it("stops stale lobby and table deliveries after a synchronous guest reply", () => {
    const { session, join, send, received } = openRoom();
    const first = join("a");
    first.onMessage((raw) => {
      const message = parseHostToClientMessage(raw);
      if (message?.type === "lobby" && message.lobby.seats[1]?.name === "Guest") {
        send("a", { type: "hello", name: "Alice" });
      }
      if (message?.type === "table-state" && message.legalActions.callAmount === 10) {
        send("a", {
          type: "action",
          handNumber: 1,
          actionSeq: message.actionSeq,
          action: { type: "call" },
        });
      }
    });
    join("b");
    expect(received("b")).toMatchObject([
      { type: "lobby", lobby: { seats: [{ id: "host" }, { name: "Alice" }, { id: "b" }] } },
    ]);
    session.startMatch();
    const count = received("b").length;
    session.submitAction({ type: "call" });
    expect(received("b").slice(count)).toMatchObject([
      {
        type: "table-state",
        view: { actingSeatId: "b", log: [{ actorId: "host" }, { actorId: "a" }] },
      },
    ]);
  });

  it("stops a table publication when a synchronous recipient closes the room", async () => {
    const { session, join, received } = openRoom();
    const first = join("a");
    join("b");
    first.onMessage((raw) => {
      if (parseHostToClientMessage(raw)?.type === "table-state") {
        void session.close();
      }
    });
    session.startMatch();
    await session.close();
    expect(received("a").some((message) => message?.type === "table-state")).toBe(true);
    expect(received("b").map((message) => message?.type)).toEqual(["lobby", "notice"]);
  });
});
