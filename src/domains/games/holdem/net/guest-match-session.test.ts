import { setImmediate } from "node:timers/promises";

import { describe, expect, it, onTestFinished, vi } from "vitest";

import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { getLegalActions } from "../engine/get-legal-actions.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import { MockP2pHub } from "../testing/mock-p2p-hub.ts";
import type { HoldemEvent, HoldemObserver } from "../types/observability.ts";
import type {
  HostToClientMessage,
  LobbySnapshot,
  P2pMessage,
  P2pNoticeCode,
} from "../types/p2p-protocol.ts";
import { GuestMatchSession } from "./guest-match-session.ts";
import type { GuestSessionOptions, GuestSessionSnapshot } from "./guest-match-session.ts";
import { parseClientToHostMessage } from "./parse-client-to-host-message.ts";
import { serializeP2pMessage } from "./serialize-p2p-message.ts";

const lobby: LobbySnapshot = {
  roomCode: "PLAY23",
  hostPeerId: "host",
  status: "playing",
  maxSeats: 2,
  seats: [
    { id: "guest", name: "Alice Smith", kind: "human", isHost: false },
    { id: "host", name: "Bob", kind: "human", isHost: true },
  ],
};
const state = createMatch(lobby.seats, undefined, () => 0.5);
const table = {
  type: "table-state",
  actionSeq: 23,
  view: { ...projectTableView(state, "guest"), handNumber: 7 },
  legalActions: getLegalActions(state, "guest"),
  statusMessage: "Your turn",
} satisfies HostToClientMessage;
const context = { scope: "guest", roomCode: "PLAY23", timestamp: 42 };
const discovered = { ...context, type: "host-discovered", hostPeerId: "host" };

/** 동기 응답으로 발생한 이벤트를 포함해 세션이 종료될 때까지 모든 진단 정보를 기록합니다. */
function openGuest(hub = new MockP2pHub(), playerName = "  Alice   Smith  ") {
  const events: HoldemEvent[] = [];
  const updates: GuestSessionSnapshot[] = [];
  const transport = hub.connect("guest");
  const options: GuestSessionOptions = {
    transport,
    playerName,
    now: () => 42,
    onEvent: (event) => events.push(event),
    onUpdate: (snapshot) => updates.push(snapshot),
  };
  const session = new GuestMatchSession(options);
  onTestFinished(async () => {
    await session.close();
    for (const event of events) {
      const json = JSON.stringify(event);
      expect(json).not.toContain('"deck"');
      expect(json).not.toContain('"holeCards"');
    }
  });

  function send(message: P2pMessage, from = "host") {
    hub.send(from, "guest", serializeP2pMessage(message));
  }

  return { hub, transport, session, events, updates, send };
}

/** 방에 참여하는 도중에 받은 인사를 포함해 모든 인사에 즉시 응답합니다. */
function connectHost(hub: MockP2pHub) {
  const host = hub.connect("host");
  onTestFinished(() => host.leave());
  host.onMessage((payload, from) => {
    if (parseClientToHostMessage(payload)?.type === "hello") {
      hub.send("host", from, serializeP2pMessage({ type: "lobby", lobby }));
    }
  });
  host.onPeerJoin(() => undefined);
}

describe("GuestMatchSession", () => {
  it.each(["host", "guest"])("greets and discovers the host once when %s joins first", (first) => {
    const hub = new MockP2pHub();
    if (first === "host") {
      connectHost(hub);
    }
    const { session, events, updates, send } = openGuest(hub);
    if (first === "guest") {
      connectHost(hub);
    }

    expect(updates[0]).toMatchObject({
      roomCode: "PLAY23",
      selfPeerId: "guest",
      connectionState: "connecting",
      hostPeerId: null,
      tableStatus: null,
      lobby: null,
    });
    expect(session.getSnapshot()).toMatchObject({
      connectionState: "connected",
      hostPeerId: "host",
      lobby,
    });
    expect(updates.at(-1)).toEqual(session.getSnapshot());

    send({ type: "lobby", lobby });
    const other = hub.connect("other");
    onTestFinished(() => other.leave());
    other.onPeerJoin(() => undefined);
    expect(hub.packets.filter(({ from }) => from === "guest")).toEqual([
      {
        from: "guest",
        to: "host",
        payload: serializeP2pMessage({ type: "hello", name: "Alice Smith" }),
      },
    ]);
    expect(events).toEqual([discovered]);
  });

  it("greets a host discovered by lobby before peer replay with the fallback name", () => {
    const hub = new MockP2pHub();
    const { send, events } = openGuest(hub, "   ");
    send({ type: "lobby", lobby });
    connectHost(hub);

    expect(hub.packets.filter(({ from }) => from === "guest")).toEqual([
      { from: "guest", to: "host", payload: serializeP2pMessage({ type: "hello", name: "Guest" }) },
    ]);
    expect(events).toEqual([discovered]);
  });

  it("drops mismatched lobbies and premature tables without pinning a sender", () => {
    const { hub, session, updates, events, send } = openGuest();
    const initial = session.getSnapshot();
    send({ type: "lobby", lobby }, "other");
    send(table);
    send({ type: "hello", name: "Other" }, "other");
    hub.send("host", "guest", "{");

    expect(session.getSnapshot()).toEqual(initial);
    expect(updates).toEqual([initial]);
    expect(hub.packets.filter(({ from }) => from === "guest")).toHaveLength(0);
    const drop = { ...context, type: "message-dropped" };
    expect(events).toEqual([
      { ...drop, peerId: "other", reason: "Mismatched hostPeerId in lobby." },
      { ...drop, peerId: "host", reason: "Received table state before host discovery." },
      { ...drop, peerId: "host", reason: "Malformed host message." },
    ]);
  });

  it("ignores other clients and reports each forged host update or malformed packet", () => {
    const { hub, session, updates, events, send } = openGuest();
    send({ type: "lobby", lobby });
    send(table);
    const before = structuredClone(session.getSnapshot());
    const updateCount = updates.length;

    send({ type: "hello", name: "Other" }, "other");
    send({ type: "action", action: { type: "fold" }, handNumber: 7, actionSeq: 23 }, "other");
    send({ type: "lobby", lobby: { ...lobby, hostPeerId: "other", status: "waiting" } }, "other");
    send({ ...table, statusMessage: "Forged" }, "other");
    send({ type: "notice", code: "host-closed", message: "Forged" }, "other");
    hub.send("other", "guest", "{");
    hub.send("host", "guest", "{");

    expect(session.getSnapshot()).toEqual(before);
    expect(updates).toHaveLength(updateCount);
    const drop = { ...context, type: "message-dropped", peerId: "other" };
    const forged = { ...drop, reason: "Ignored host message from non-host peer." };
    expect(events).toEqual([
      discovered,
      forged,
      forged,
      forged,
      { ...drop, reason: "Malformed host message." },
      { ...drop, peerId: "host", reason: "Malformed host message." },
    ]);
  });

  it("drops another room's lobby and another seat's table without changing the guest view", () => {
    const { session, updates, events, send } = openGuest();
    const initial = session.getSnapshot();
    send({ type: "lobby", lobby: { ...lobby, roomCode: "OTHER" } });
    expect(session.getSnapshot()).toBe(initial);
    expect(updates).toHaveLength(1);

    send({ type: "lobby", lobby });
    send(table);
    const before = session.getSnapshot();
    const count = updates.length;
    expect(session.submitAction({ type: "call" })).toBe(true);
    send({ ...table, actionSeq: 24, view: projectTableView(state, "host") });
    expect(session.getSnapshot()).toBe(before);
    expect(updates).toHaveLength(count);
    expect(session.submitAction({ type: "call" })).toBe(false);
    expect(events.filter(({ type }) => type === "message-dropped")).toMatchObject([
      { peerId: "host", reason: "Mismatched roomCode in lobby." },
      { peerId: "host", reason: "Mismatched viewerSeatId in table state." },
    ]);
  });

  it("clears a structured departure on a legacy update or return to the lobby", () => {
    const { session, send } = openGuest();
    send({ type: "lobby", lobby });
    const departure = {
      ...table,
      tableStatus: { code: "seat-left", seatName: "Carol" },
      statusMessage: "Carol left the table.",
    } satisfies HostToClientMessage;
    send(departure);
    expect(session.getSnapshot()).toMatchObject({
      tableStatus: departure.tableStatus,
      statusMessage: departure.statusMessage,
    });

    send({ ...table, actionSeq: 24 });
    expect(session.getSnapshot()).toMatchObject({ tableStatus: null, statusMessage: "Your turn" });

    send({ ...departure, actionSeq: 25 });
    expect(session.getSnapshot().tableStatus).toEqual(departure.tableStatus);
    send({ type: "lobby", lobby: { ...lobby, status: "waiting" } });
    expect(session.getSnapshot()).toMatchObject({ tableStatus: null, statusMessage: null });
  });

  it("sends only a live turn to the pinned host and clears the table while waiting", () => {
    const { hub, session, updates, events, send } = openGuest();
    expect(session.submitAction({ type: "call" })).toBe(false);
    send({ type: "lobby", lobby });
    expect(session.submitAction({ type: "call" })).toBe(false);
    send(table);
    expect(updates.at(-1)).toMatchObject({
      view: table.view,
      legalActions: table.legalActions,
      statusMessage: "Your turn",
    });
    expect(session.submitAction({ type: "call" })).toBe(true);

    send({ ...table, actionSeq: 24, view: { ...table.view, actingSeatId: "host" } });
    expect(session.submitAction({ type: "call" })).toBe(false);
    // 정산 여부를 확인하는 조건만 검증하도록 게스트를 활성 상태로 유지합니다.
    const { result } = applyAction(state, { type: "fold" });
    send({ ...table, actionSeq: 25, view: { ...table.view, result } });
    expect(session.getSnapshot().view?.result?.reason).toBe("fold");
    expect(session.submitAction({ type: "call" })).toBe(false);

    send({ type: "lobby", lobby: { ...lobby, status: "waiting" } });
    expect(session.getSnapshot()).toMatchObject({
      lobby: { status: "waiting" },
      view: null,
      legalActions: null,
      statusMessage: null,
    });
    expect(session.submitAction({ type: "call" })).toBe(false);
    expect(hub.packets.filter(({ from }) => from === "guest")).toEqual([
      {
        from: "guest",
        to: "host",
        payload: serializeP2pMessage({ type: "hello", name: "Alice Smith" }),
      },
      {
        from: "guest",
        to: "host",
        payload: serializeP2pMessage({
          type: "action",
          handNumber: 7,
          actionSeq: 23,
          action: { type: "call" },
        }),
      },
    ]);
    expect(hub.broadcasts).toHaveLength(0);
    expect(events).toEqual([
      discovered,
      { ...context, type: "action-submitted", seatId: "guest", handNumber: 7, actionType: "call" },
    ]);
  });

  it("rejects an invalid raise without sending, reporting or locking the turn", () => {
    const { hub, session, events, send } = openGuest();
    send({ type: "lobby", lobby });
    send(table);
    const count = hub.packets.length;

    expect(session.submitAction({ type: "raise", amount: Number.NaN })).toBe(false);
    expect(hub.packets).toHaveLength(count);
    expect(events).toEqual([discovered]);
    expect(session.submitAction({ type: "check" })).toBe(true);
  });

  it("reads the action once and sends only its validated fields", () => {
    const { hub, session, events, send } = openGuest();
    send({ type: "lobby", lobby });
    send(table);
    let reads = 0;
    const action = {
      get type(): "check" {
        if (++reads > 1) {
          throw new Error("Action read twice");
        }
        return "check";
      },
      privateCards: ["Ac", "Ad"],
    };

    expect(session.submitAction(action)).toBe(true);
    expect(reads).toBe(1);
    expect(hub.packets.at(-1)?.payload).toBe(
      serializeP2pMessage({
        type: "action",
        handNumber: 7,
        actionSeq: 23,
        action: { type: "check" },
      }),
    );
    expect(events.at(-1)).toEqual({
      ...context,
      type: "action-submitted",
      handNumber: 7,
      seatId: "guest",
      actionType: "check",
    });
  });

  it("ignores delayed tables from the previous game while waiting in the lobby", () => {
    const { session, send } = openGuest();
    send({ type: "lobby", lobby });
    send(table);
    expect(session.submitAction({ type: "call" })).toBe(true);
    send({ type: "lobby", lobby: { ...lobby, status: "waiting" } });
    const waiting = session.getSnapshot();
    expect(waiting.view).toBeNull();

    for (const actionSeq of [22, 23]) {
      send({ ...table, actionSeq });
      expect(session.getSnapshot()).toBe(waiting);
      expect(session.submitAction({ type: "call" })).toBe(false);
    }
    send({ ...table, actionSeq: 24 });
    expect(session.submitAction({ type: "call" })).toBe(true);
  });

  it("ignores older tables without rolling back the view or unlocking an action", () => {
    const { session, updates, send } = openGuest();
    send({ type: "lobby", lobby });
    send(table);
    expect(session.submitAction({ type: "call" })).toBe(true);
    const before = session.getSnapshot();
    const count = updates.length;

    send({ ...table, actionSeq: 22, statusMessage: "Old turn" });
    expect(session.getSnapshot()).toBe(before);
    expect(updates).toHaveLength(count);
    expect(session.submitAction({ type: "fold" })).toBe(false);
  });

  it("refreshes the same turn without unlocking its pending action", () => {
    const { session, send } = openGuest();
    send({ type: "lobby", lobby });
    send(table);
    expect(session.submitAction({ type: "call" })).toBe(true);

    send({ ...table, statusMessage: "Updated" });
    expect(session.getSnapshot().statusMessage).toBe("Updated");
    expect(session.submitAction({ type: "fold" })).toBe(false);
    send({ type: "notice", code: "illegal-action", message: "Try again." });
    expect(session.submitAction({ type: "fold" })).toBe(true);
  });

  it("allows another submission after each rejection or a new table", () => {
    const { session, send } = openGuest();
    send({ type: "lobby", lobby });
    send(table);
    for (const code of ["illegal-action", "not-your-turn"] satisfies P2pNoticeCode[]) {
      expect(session.submitAction({ type: "call" })).toBe(true);
      expect(session.submitAction({ type: "fold" })).toBe(false);
      send({ type: "notice", code, message: "Try again." });
    }
    expect(session.submitAction({ type: "call" })).toBe(true);
    send({ ...table, actionSeq: 24 });
    expect(session.submitAction({ type: "call" })).toBe(true);
  });

  it("unlocks a pending action when the transport reports a failed send to the host", () => {
    const { hub, session, send } = openGuest();
    send({ type: "lobby", lobby });
    send(table);
    expect(session.submitAction({ type: "call" })).toBe(true);
    const failure = { code: "send-failed", message: "Delivery failed." };
    hub.fail("guest", { ...failure, peerId: "other" });
    expect(session.submitAction({ type: "call" })).toBe(false);
    hub.fail("guest", { ...failure, peerId: "host" });
    expect(session.submitAction({ type: "call" })).toBe(true);
  });

  it("unlocks only the action identified by the failed payload", () => {
    const { hub, session, send } = openGuest();
    send({ type: "lobby", lobby });
    send(table);
    expect(session.submitAction({ type: "call" })).toBe(true);
    send({ ...table, actionSeq: 24 });
    expect(session.submitAction({ type: "call" })).toBe(true);

    const failure = { code: "send-failed", peerId: "host", message: "Delivery failed." };
    const payloads = hub.packets
      .filter(({ from }) => from === "guest")
      .map(({ payload }) => payload);
    expect(payloads.map(parseClientToHostMessage)).toMatchObject([
      { type: "hello" },
      { type: "action", actionSeq: 23 },
      { type: "action", actionSeq: 24 },
    ]);
    for (const payload of [...payloads.slice(0, 2), "{"]) {
      hub.fail("guest", { ...failure, payload });
      expect(session.submitAction({ type: "fold" })).toBe(false);
    }
    hub.fail("guest", { ...failure, payload: payloads[2] });
    expect(session.submitAction({ type: "fold" })).toBe(true);
  });

  it("handles rejected hello and action sends locally and unlocks the failed action", async () => {
    const { session, transport, events, send } = openGuest();
    const helloError = new Error("Greeting failed");
    const actionError = new Error("Action failed");
    const sending = vi.spyOn(transport, "sendTo");
    onTestFinished(() => {
      sending.mockRestore();
    });
    sending.mockRejectedValueOnce(helloError).mockRejectedValueOnce(actionError);
    const unhandled = vi.fn<() => void>();
    process.on("unhandledRejection", unhandled);
    onTestFinished(() => {
      process.off("unhandledRejection", unhandled);
    });

    send({ type: "lobby", lobby });
    await setImmediate();
    expect(session.getSnapshot().error?.cause).toBe(helloError);
    send(table);
    expect(session.submitAction({ type: "call" })).toBe(true);
    expect(session.submitAction({ type: "call" })).toBe(false);
    await setImmediate();
    expect(unhandled).not.toHaveBeenCalled();
    expect(session.getSnapshot().error?.cause).toBe(actionError);
    const failure = { ...context, type: "transport-error", code: "send-failed", peerId: "host" };
    expect(events).toEqual([
      discovered,
      { ...failure, message: helloError.message },
      { ...context, type: "action-submitted", seatId: "guest", handNumber: 7, actionType: "call" },
      { ...failure, message: actionError.message },
    ]);
    expect(session.submitAction({ type: "call" })).toBe(true);
  });

  it.each(["room-full", "match-in-progress"] satisfies P2pNoticeCode[])(
    "reports %s before admission and stops greeting peers",
    (code) => {
      const { hub, session, events, send } = openGuest();
      const message = "Cannot join.";
      send({ type: "notice", code, message });
      connectHost(hub);
      send({ type: "lobby", lobby });

      expect(session.getSnapshot()).toMatchObject({
        connectionState: "rejected",
        notice: { code, message },
      });
      expect(session.submitAction({ type: "call" })).toBe(false);
      expect(hub.packets.filter(({ from }) => from === "guest")).toHaveLength(0);
      expect(events).toEqual([
        { ...context, type: "peer-rejected", peerId: "host", code, reason: message },
      ]);
    },
  );

  it("reports turn rejections with the available hand number until the next table", () => {
    const { session, events, send } = openGuest();
    send({ type: "lobby", lobby });
    send({ type: "notice", code: "not-your-turn", message: "Wait." });
    expect(session.getSnapshot().notice).toEqual({ code: "not-your-turn", message: "Wait." });
    send(table);
    expect(session.getSnapshot().notice).toBeNull();
    send({ type: "notice", code: "illegal-action", message: "Invalid raise." });
    expect(session.getSnapshot()).toMatchObject({
      connectionState: "connected",
      notice: { code: "illegal-action", message: "Invalid raise." },
    });
    const rejection = { ...context, type: "action-rejected", seatId: "guest" };
    expect(events).toEqual([
      discovered,
      { ...rejection, handNumber: 0, code: "not-your-turn", reason: "Wait." },
      { ...rejection, handNumber: 7, code: "illegal-action", reason: "Invalid raise." },
    ]);
  });

  it("attributes a closure before discovery to the sender without pinning it", () => {
    const { session, events, send } = openGuest();
    send({ type: "notice", code: "host-closed", message: "Room closed." });

    expect(session.getSnapshot()).toMatchObject({
      connectionState: "host-disconnected",
      hostPeerId: null,
      notice: { code: "host-closed", message: "Room closed." },
    });
    expect(events).toEqual([
      { ...context, type: "host-disconnected", hostPeerId: "host", reason: "Room closed." },
    ]);
  });

  it.each(["notice", "disconnect"])("blocks an active turn after host loss by %s", (mode) => {
    const { hub, session, events, send } = openGuest();
    connectHost(hub);
    send(table);
    const before = hub.packets.length;
    const reason = mode === "notice" ? "Room closed." : "Host disconnected.";
    if (mode === "notice") {
      send({ type: "notice", code: "host-closed", message: reason });
    } else {
      hub.disconnect("host");
    }

    expect(session.getSnapshot()).toMatchObject({
      connectionState: "host-disconnected",
      notice: { code: "host-closed", message: reason },
    });
    expect(session.submitAction({ type: "call" })).toBe(false);
    expect(hub.packets.slice(before).filter(({ from }) => from === "guest")).toHaveLength(0);
    expect(events).toEqual([
      discovered,
      { ...context, type: "host-disconnected", hostPeerId: "host", reason },
    ]);
  });

  it("keeps transport details local and reports only the public error fields", () => {
    const { hub, session, updates, events, send } = openGuest();
    hub.fail("guest");
    const error = {
      code: "send-failed",
      message: "Delivery failed.",
      peerId: "host",
      turnConfigured: true,
      cause: { deck: state.deck, holeCards: state.seats[0]?.holeCards },
    };
    hub.fail("guest", error);
    expect(updates.at(-1)?.error).toBe(error);
    send({ type: "lobby", lobby });
    send(table);
    expect(session.getSnapshot().error).toBe(error);
    expect(events).toStrictEqual([
      { ...context, type: "transport-error", code: "offline", message: "Offline" },
      {
        ...context,
        type: "transport-error",
        code: "send-failed",
        message: "Delivery failed.",
        peerId: "host",
      },
      discovered,
    ]);
  });

  it("ignores a late hello failure after peer replay aborts construction", async () => {
    const hub = new MockP2pHub();
    const transport = hub.connect("guest");
    onTestFinished(transport.leave);
    const hello = Promise.withResolvers<void>();
    onTestFinished(() => hello.resolve());
    const sendTo = vi.fn<typeof transport.sendTo>(() => hello.promise);
    const onUpdate = vi.fn<GuestSessionOptions["onUpdate"]>();
    const onEvent = vi.fn<HoldemObserver>();
    const failure = new Error("Replay failed");
    const create = () =>
      new GuestMatchSession({
        transport: {
          ...transport,
          sendTo,
          onPeerJoin: (handler) => {
            handler("host");
            throw failure;
          },
        },
        playerName: "Guest",
        onUpdate,
        onEvent,
      });

    expect(create).toThrow(failure);
    expect(sendTo).toHaveBeenCalledTimes(1);
    hello.reject(new Error("Greeting failed"));
    await setImmediate();
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onEvent).not.toHaveBeenCalled();
    expect(hub.departures).toEqual([]);
  });

  it("isolates observer exceptions when reporting a rejected send", async () => {
    const hub = new MockP2pHub();
    const failure = new Error("Greeting failed");
    const onEvent = vi.fn<HoldemObserver>((event) => {
      if (event.type === "transport-error") {
        throw new Error("Observer unavailable");
      }
    });
    const session = new GuestMatchSession({
      transport: {
        ...hub.connect("guest"),
        sendTo: async () => {
          throw failure;
        },
      },
      playerName: "Guest",
      onUpdate: () => undefined,
      onEvent,
    });
    onTestFinished(() => session.close());
    const unhandled = vi.fn<() => void>();
    process.on("unhandledRejection", unhandled);
    onTestFinished(() => {
      process.off("unhandledRejection", unhandled);
    });

    connectHost(hub);
    await setImmediate();
    expect(session.getSnapshot().error?.cause).toBe(failure);
    expect(onEvent).toHaveBeenCalledWith(expect.objectContaining({ type: "transport-error" }));
    expect(unhandled).not.toHaveBeenCalled();
  });

  it("preserves unsubscribe, leave and observer failures in cleanup order", async () => {
    const hub = new MockP2pHub();
    const transport = hub.connect("guest");
    onTestFinished(transport.leave);
    const stopJoinsError = new Error("Cannot unsubscribe from arrivals");
    const stopLeavesError = new Error("Cannot unsubscribe from departures");
    const leaveError = new Error("Cannot leave");
    const observerError = new Error("Cannot report closure");
    const session = new GuestMatchSession({
      transport: {
        ...transport,
        onPeerJoin: () => () => {
          throw stopJoinsError;
        },
        onPeerLeave: () => () => {
          throw stopLeavesError;
        },
        leave: async () => {
          throw leaveError;
        },
      },
      playerName: "Guest",
      onUpdate: () => undefined,
      onEvent: (event) => {
        if (event.type === "session-closed") {
          throw observerError;
        }
      },
    });

    const closing = session.close();
    await expect(closing).rejects.toBeInstanceOf(AggregateError);
    await expect(closing).rejects.toHaveProperty("errors", [
      stopJoinsError,
      stopLeavesError,
      leaveError,
      observerError,
    ]);
    expect(session.close()).toBe(closing);
    hub.fail("guest");
    expect(session.getSnapshot().error).toBeNull();
  });

  it("shares the same promise when transport.leave calls close synchronously", async () => {
    const { session, transport, events } = openGuest();
    const { leave } = transport;
    let reentered: Promise<void> | undefined;
    const leaving = vi.spyOn(transport, "leave").mockImplementationOnce(() => {
      reentered = session.close();
      return leave();
    });
    onTestFinished(() => {
      leaving.mockRestore();
    });

    const closing = session.close();
    await closing;
    expect(reentered).toBe(closing);
    expect(leaving).toHaveBeenCalledTimes(1);
    expect(events).toEqual([{ ...context, type: "session-closed" }]);
  });

  it("waits for hello and action sends without publishing a late failure", async () => {
    const { hub, session, transport, events, updates, send } = openGuest();
    const hello = Promise.withResolvers<void>();
    const action = Promise.withResolvers<void>();
    const sending = vi
      .spyOn(transport, "sendTo")
      .mockReturnValueOnce(hello.promise)
      .mockReturnValueOnce(action.promise);
    onTestFinished(() => {
      sending.mockRestore();
    });
    send({ type: "lobby", lobby });
    send(table);
    const isSubmitted = session.submitAction({ type: "call" });
    const before = session.getSnapshot();
    const count = updates.length;
    const closing = session.close();
    try {
      expect(isSubmitted).toBe(true);
      expect(session.submitAction({ type: "fold" })).toBe(false);
      expect(sending).toHaveBeenCalledTimes(2);
      action.reject(new Error("Action failed"));
      await setImmediate();
      expect(hub.departures).toEqual([]);
    } finally {
      hello.resolve();
      action.resolve();
      await closing;
    }
    expect(hub.departures).toEqual(["guest"]);
    expect(session.getSnapshot()).toBe(before);
    expect(updates).toHaveLength(count);
    expect(events.map(({ type }) => type)).toEqual([
      "host-discovered",
      "action-submitted",
      "session-closed",
    ]);
  });

  it("unsubscribes immediately and reports closure once after leaving", async () => {
    const { hub, session, transport, events, updates, send } = openGuest();
    send({ type: "lobby", lobby });
    send(table);
    const updateCount = updates.length;
    const gate = Promise.withResolvers<void>();
    const { leave } = transport;
    const leaving = vi.spyOn(transport, "leave").mockImplementation(async () => {
      await gate.promise;
      await leave();
    });
    const closing = session.close();
    try {
      expect(session.close()).toBe(closing);
      expect(session.submitAction({ type: "call" })).toBe(false);
      hub.fail("guest");
      send({ type: "notice", code: "host-closed", message: "Late" });
      expect(updates).toHaveLength(updateCount);
      expect(events).toEqual([discovered]);
    } finally {
      gate.resolve();
      await closing;
    }
    await session.close();
    expect(leaving).toHaveBeenCalledTimes(1);
    expect(hub.departures).toEqual(["guest"]);
    expect(events).toEqual([discovered, { ...context, type: "session-closed" }]);
  });
});
