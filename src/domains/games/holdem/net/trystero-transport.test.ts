import { describe, expect, it, onTestFinished, vi } from "vitest";

import type { HoldemEvent } from "../types/observability.ts";
import type { P2pTransportError } from "../types/p2p-transport.ts";
import { TrysteroTransport } from "./trystero-transport.ts";
import type { TrysteroRoomLike, TrysteroTransportOptions } from "./trystero-transport.ts";

function signal<Args extends unknown[]>() {
  const listeners = new Set<(...args: Args) => void>();
  return {
    listeners,
    subscribe: (handler: (...args: Args) => void) => {
      listeners.add(handler);
      return () => {
        listeners.delete(handler);
      };
    },
    emit: (...args: Args) => {
      for (const listener of listeners) {
        listener(...args);
      }
    },
  };
}

function roomFixture() {
  const messages = signal<[unknown, { peerId: string }]>();
  const joins = signal<[{ peerId: string }]>();
  const leaves = signal<[{ peerId: string }]>();
  const errors = signal<[P2pTransportError]>();
  const send = vi
    .fn<ReturnType<TrysteroRoomLike["makeAction"]>["send"]>()
    .mockResolvedValue(undefined);
  const room = {
    ready: Promise.resolve(),
    getSelf: vi.fn<TrysteroRoomLike["getSelf"]>().mockResolvedValue({ peerId: "local" }),
    makeAction: vi.fn<TrysteroRoomLike["makeAction"]>().mockReturnValue({
      send,
      onMessage: messages.subscribe,
    }),
    onPeerJoin: vi.fn<TrysteroRoomLike["onPeerJoin"]>(joins.subscribe),
    onPeerLeave: leaves.subscribe,
    onError: errors.subscribe,
    leave: vi.fn<TrysteroRoomLike["leave"]>().mockResolvedValue(undefined),
  } satisfies TrysteroRoomLike;
  const joinRoom = vi.fn<NonNullable<TrysteroTransportOptions["joinRoom"]>>().mockReturnValue(room);
  const events: HoldemEvent[] = [];
  const options = {
    joinRoom,
    now: () => 42,
    onEvent: (event) => {
      events.push(event);
    },
  } satisfies TrysteroTransportOptions;

  async function connect() {
    const transport = await TrysteroTransport.connect(" play23 ", options);
    onTestFinished(transport.leave);
    return transport;
  }

  return { room, options, connect, events, messages, joins, leaves, errors, send };
}

/** 각 구독 채널에 이벤트를 한 번씩 발생시킬 수 있는 방을 준비합니다. */
async function subscriptionFixture() {
  const { connect, messages, joins, leaves, errors } = roomFixture();
  const transport = await connect();
  const guest = { peerId: "guest" };
  const visit = () => {
    joins.emit(guest);
    leaves.emit(guest);
  };
  const emit = {
    onMessage: () => messages.emit("hello", guest),
    onPeerJoin: visit,
    onPeerLeave: visit,
    onError: () => errors.emit({ code: "offline", message: "Offline" }),
  };
  return { transport, emit };
}

describe("TrysteroTransport.connect", () => {
  it("joins the normalized room and announces the local peer on the Hold'em channel", async () => {
    const { room, options, connect, events } = roomFixture();
    const transport = await connect();

    expect(options.joinRoom).toHaveBeenCalledExactlyOnceWith(
      { appId: "imhonglu.github.io/holdem", identity: "none", maxUsers: 6 },
      "PLAY23",
    );
    expect(room.makeAction).toHaveBeenCalledExactlyOnceWith("holdem");
    expect(transport.roomCode).toBe("PLAY23");
    expect(transport.selfPeerId).toBe("local");
    expect(events).toEqual([
      {
        type: "transport-connected",
        scope: "transport",
        roomCode: "PLAY23",
        selfPeerId: "local",
        timestamp: 42,
      },
    ]);
  });

  it("loads Trystero on demand and honors custom room settings", async () => {
    const { options } = roomFixture();
    vi.doMock("trystero", () => ({ joinRoom: options.joinRoom }));
    onTestFinished(() => {
      vi.doUnmock("trystero");
    });

    const transport = await TrysteroTransport.connect("test", { appId: "custom", maxUsers: 2 });
    onTestFinished(transport.leave);

    expect(options.joinRoom).toHaveBeenCalledExactlyOnceWith(
      { appId: "custom", identity: "none", maxUsers: 2 },
      "TEST",
    );
  });

  it("rejects an invalid invitation before opening a room", async () => {
    const { options } = roomFixture();
    await expect(TrysteroTransport.connect("bad code", options)).rejects.toThrow(RangeError);
    expect(options.joinRoom).not.toHaveBeenCalled();
  });

  it("targets private messages and omits options for broadcasts", async () => {
    const { connect, send } = roomFixture();
    const { sendTo, broadcast } = await connect();
    await sendTo("guest", "private");
    await broadcast("public");

    expect(send.mock.calls).toEqual([["private", { target: "guest" }], ["public"]]);
  });

  it("reports the failed payload and cause only to local error subscribers", async () => {
    const { connect, send, events } = roomFixture();
    const transport = await connect();
    const handler = vi.fn<(error: P2pTransportError) => void>();
    transport.onError(handler);
    const cause = new Error("Delivery failed");
    send.mockRejectedValueOnce(cause);
    await transport.sendTo("guest", "private");

    expect(handler).toHaveBeenCalledExactlyOnceWith({
      code: "send-failed",
      message: "Delivery failed",
      peerId: "guest",
      payload: "private",
      cause,
    });
    expect(handler.mock.calls[0]?.[0].cause).toBe(cause);
    expect(events.slice(1)).toEqual([
      {
        type: "transport-error",
        scope: "transport",
        timestamp: 42,
        roomCode: "PLAY23",
        code: "send-failed",
        message: "Delivery failed",
        peerId: "guest",
      },
    ]);
  });

  it("reports room errors independently of local error subscriptions", async () => {
    const { connect, errors, events } = roomFixture();
    const { onError } = await connect();
    const handler = vi.fn<(error: P2pTransportError) => void>();
    const unsubscribe = onError(handler);
    const error = {
      code: "timeout",
      message: "Peer unavailable",
      peerId: "remote",
      turnConfigured: false,
      cause: new Error("Network lost"),
    };
    errors.emit(error);
    unsubscribe();
    errors.emit({ code: "offline", message: "Offline" });

    expect(handler).toHaveBeenCalledExactlyOnceWith(error);
    expect(events.slice(1)).toEqual([
      {
        type: "transport-error",
        scope: "transport",
        timestamp: 42,
        roomCode: "PLAY23",
        code: "timeout",
        message: "Peer unavailable",
        peerId: "remote",
      },
      {
        type: "transport-error",
        scope: "transport",
        timestamp: 42,
        roomCode: "PLAY23",
        code: "offline",
        message: "Offline",
      },
    ]);
  });

  it("replays peers to late listeners and observes each membership change once", async () => {
    const { connect, room, joins, leaves, events } = roomFixture();
    const { onPeerJoin, onPeerLeave } = await connect();
    const first = vi.fn<(peerId: string) => void>();
    const second = vi.fn<(peerId: string) => void>();
    const departed = vi.fn<(peerId: string) => void>();
    const stop = onPeerJoin(first);
    onPeerLeave(departed);
    expect(room.onPeerJoin.mock.calls[0]?.[1]).toEqual({ replay: true });

    joins.emit({ peerId: "guest" });
    onPeerJoin(second);
    stop();
    leaves.emit({ peerId: "guest" });
    const late = vi.fn<(peerId: string) => void>();
    onPeerJoin(late);

    expect(first).toHaveBeenCalledExactlyOnceWith("guest");
    expect(second).toHaveBeenCalledExactlyOnceWith("guest");
    expect(departed).toHaveBeenCalledExactlyOnceWith("guest");
    expect(late).not.toHaveBeenCalled();
    const context = { scope: "transport", timestamp: 42, roomCode: "PLAY23", peerId: "guest" };
    expect(events.slice(1)).toEqual([
      { ...context, type: "peer-joined" },
      { ...context, type: "peer-left" },
    ]);

    joins.emit({ peerId: "guest" });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);
    expect(late).toHaveBeenCalledExactlyOnceWith("guest");
  });

  it("removes only the new listener when peer replay throws", async () => {
    const { connect, joins } = roomFixture();
    const transport = await connect();
    const existing = vi.fn<(peerId: string) => void>();
    transport.onPeerJoin(existing);
    joins.emit({ peerId: "first" });
    const failure = new Error("Replay failed");
    const listener = vi.fn<(peerId: string) => void>().mockImplementationOnce(() => {
      throw failure;
    });

    expect(() => transport.onPeerJoin(listener)).toThrow(failure);
    joins.emit({ peerId: "second" });
    expect(listener).toHaveBeenCalledExactlyOnceWith("first");
    expect(existing).toHaveBeenLastCalledWith("second");
  });

  it("keeps the original subscription when replaying to the same handler fails", async () => {
    const { connect, joins } = roomFixture();
    const { onPeerJoin } = await connect();
    const handler = vi.fn<(peerId: string) => void>();
    onPeerJoin(handler);
    joins.emit({ peerId: "first" });
    const failure = new Error("Replay failed");
    handler.mockImplementationOnce(() => {
      throw failure;
    });

    expect(() => onPeerJoin(handler)).toThrow(failure);
    joins.emit({ peerId: "second" });

    expect(handler.mock.calls).toEqual([["first"], ["first"], ["second"]]);
  });

  it("unsubscribes duplicate onPeerJoin registrations independently", async () => {
    const { connect, joins } = roomFixture();
    const { onPeerJoin } = await connect();
    const handler = vi.fn<(peerId: string) => void>();
    const stopFirst = onPeerJoin(handler);
    const stopSecond = onPeerJoin(handler);

    joins.emit({ peerId: "first" });
    stopFirst();
    stopFirst();
    joins.emit({ peerId: "second" });
    stopSecond();
    joins.emit({ peerId: "third" });

    expect(handler.mock.calls).toEqual([["first"], ["first"], ["second"]]);
  });

  it.each(["onMessage", "onPeerLeave", "onError"] as const)(
    "unsubscribes duplicate %s registrations independently",
    async (channel) => {
      const { transport, emit } = await subscriptionFixture();
      const handler = vi.fn<() => void>();
      const stopFirst = transport[channel](handler);
      const stopSecond = transport[channel](handler);

      emit[channel]();
      expect(handler).toHaveBeenCalledTimes(2);

      handler.mockClear();
      stopFirst();
      stopFirst();
      emit[channel]();
      expect(handler).toHaveBeenCalledTimes(1);

      handler.mockClear();
      stopSecond();
      emit[channel]();
      expect(handler).not.toHaveBeenCalled();
    },
  );

  it.each(["onMessage", "onPeerJoin", "onPeerLeave", "onError"] as const)(
    "calls new listeners and skips removed listeners during the same %s delivery",
    async (channel) => {
      const { transport, emit } = await subscriptionFixture();
      const removed = vi.fn<() => void>();
      const added = vi.fn<() => void>();
      transport[channel](() => {
        stop();
        transport[channel](added);
      });
      const stop = transport[channel](removed);

      emit[channel]();

      expect(removed).not.toHaveBeenCalled();
      // 입장 구독은 기존 피어를 즉시 알린 뒤 현재 입장 이벤트도 전달합니다.
      expect(added).toHaveBeenCalledTimes(channel === "onPeerJoin" ? 2 : 1);
    },
  );

  it("notifies departure subscribers even when the observer throws", async () => {
    const { connect, joins, leaves, options } = roomFixture();
    options.onEvent = (event) => {
      if (event.type === "peer-left") {
        throw new Error("Observer failed");
      }
    };
    const { onPeerLeave } = await connect();
    const departed = vi.fn<(peerId: string) => void>();
    onPeerLeave(departed);
    joins.emit({ peerId: "guest" });
    leaves.emit({ peerId: "guest" });

    expect(departed).toHaveBeenCalledExactlyOnceWith("guest");
  });

  it("forwards only string messages with the sender until unsubscribed", async () => {
    const { connect, messages } = roomFixture();
    const { onMessage } = await connect();
    const handler = vi.fn<(payload: string, from: string) => void>();
    const stop = onMessage(handler);
    messages.emit({ invalid: true }, { peerId: "guest" });
    messages.emit("hello", { peerId: "guest" });
    stop();
    messages.emit("ignored", { peerId: "guest" });
    expect(handler).toHaveBeenCalledExactlyOnceWith("hello", "guest");
  });

  it.each(["ready", "getSelf"])("keeps the %s failure ahead of the leave failure", async (step) => {
    const { room, connect, events } = roomFixture();
    const failure = new Error("Cannot connect");
    if (step === "ready") {
      room.ready = Promise.reject(failure);
    } else {
      room.getSelf.mockRejectedValueOnce(failure);
    }
    const leaveError = new Error("Cannot leave");
    room.leave.mockRejectedValueOnce(leaveError);

    const caught = await connect().catch((error: unknown) => error);
    expect(caught).toBeInstanceOf(AggregateError);
    if (!(caught instanceof AggregateError)) {
      throw caught;
    }
    expect(caught.errors).toHaveLength(2);
    expect(caught.errors[0]).toBe(failure);
    expect(caught.errors[1]).toBe(leaveError);
    expect(room.leave).toHaveBeenCalledTimes(1);
    expect(room.getSelf).toHaveBeenCalledTimes(step === "ready" ? 0 : 1);
    expect(room.makeAction).not.toHaveBeenCalled();
    expect(events).toEqual([
      {
        type: "transport-error",
        scope: "transport",
        timestamp: 42,
        roomCode: "PLAY23",
        code: "connect-failed",
        message: "Cannot connect",
      },
    ]);
  });

  it("still closes the room when reporting a connection failure throws", async () => {
    const { room, options } = roomFixture();
    const failure = new Error("No identity");
    room.getSelf.mockRejectedValueOnce(failure);
    options.onEvent = () => {
      throw new Error("Observer failed");
    };

    await expect(TrysteroTransport.connect("PLAY23", options)).rejects.toBe(failure);
    expect(room.leave).toHaveBeenCalledTimes(1);
  });

  it("propagates observer failures during the room's initial peer replay", async () => {
    const { room, options, connect, joins } = roomFixture();
    const failure = new Error("Cannot report initial peer");
    room.onPeerJoin.mockImplementationOnce((handler) => {
      handler({ peerId: "guest" });
      return joins.subscribe(handler);
    });
    options.onEvent = (event) => {
      if (event.type === "peer-joined") {
        throw failure;
      }
    };

    await expect(connect()).rejects.toBe(failure);
    expect(room.leave).toHaveBeenCalledTimes(1);
  });

  it("releases partial subscriptions if setting up the room fails", async () => {
    const { room, connect, messages, errors } = roomFixture();
    const failure = new Error("Cannot subscribe");
    room.onPeerJoin.mockImplementationOnce(() => {
      throw failure;
    });

    await expect(connect()).rejects.toBe(failure);
    expect(messages.listeners.size).toBe(0);
    expect(errors.listeners.size).toBe(0);
    expect(room.leave).toHaveBeenCalledTimes(1);
  });

  it("keeps the setup error ahead of rollback failures", async () => {
    const { room, connect, messages, errors } = roomFixture();
    const setupError = new Error("Cannot subscribe to departures");
    const unsubscribeError = new Error("Cannot unsubscribe from arrivals");
    const leaveError = new Error("Cannot leave");
    room.onPeerJoin.mockReturnValueOnce(() => {
      throw unsubscribeError;
    });
    room.onPeerLeave = () => {
      throw setupError;
    };
    room.leave.mockRejectedValueOnce(leaveError);

    const connecting = connect();
    await expect(connecting).rejects.toBeInstanceOf(AggregateError);
    await expect(connecting).rejects.toHaveProperty("errors", [
      setupError,
      unsubscribeError,
      leaveError,
    ]);
    expect(messages.listeners.size).toBe(0);
    expect(errors.listeners.size).toBe(0);
    expect(room.leave).toHaveBeenCalledTimes(1);
  });

  it("rejects leave with the original error when only one step fails", async () => {
    const { room, options, events } = roomFixture();
    const failure = new Error("Cannot leave");
    room.leave.mockRejectedValueOnce(failure);
    const transport = await TrysteroTransport.connect("PLAY23", options);

    await expect(transport.leave()).rejects.toBe(failure);
    expect(events.at(-1)?.type).toBe("session-closed");
  });

  it("preserves reverse unsubscribe order before room and observer errors", async () => {
    const { room, options, messages, errors } = roomFixture();
    const stopLeavesError = new Error("Cannot unsubscribe from departures");
    const stopJoinsError = new Error("Cannot unsubscribe from arrivals");
    const leaveError = new Error("Cannot leave");
    const observerError = new Error("Cannot report closure");
    room.onPeerLeave = () => () => {
      throw stopLeavesError;
    };
    room.onPeerJoin.mockReturnValueOnce(() => {
      throw stopJoinsError;
    });
    room.leave.mockRejectedValueOnce(leaveError);
    options.onEvent = (event) => {
      if (event.type === "session-closed") {
        throw observerError;
      }
    };
    const transport = await TrysteroTransport.connect("PLAY23", options);

    const closing = transport.leave();
    await expect(closing).rejects.toBeInstanceOf(AggregateError);
    await expect(closing).rejects.toHaveProperty("message", "Failed to close Trystero transport.");
    await expect(closing).rejects.toHaveProperty("errors", [
      stopLeavesError,
      stopJoinsError,
      leaveError,
      observerError,
    ]);
    expect(messages.listeners.size).toBe(0);
    expect(errors.listeners.size).toBe(0);
    expect(transport.leave()).toBe(closing);
    expect(room.leave).toHaveBeenCalledTimes(1);
  });

  it("shares the same promise when room.leave calls leave synchronously", async () => {
    const { connect, room, events } = roomFixture();
    const transport = await connect();
    let reentered: Promise<void> | undefined;
    room.leave.mockImplementationOnce(async () => {
      reentered = transport.leave();
    });

    const closing = transport.leave();
    await closing;
    expect(reentered).toBe(closing);
    expect(room.leave).toHaveBeenCalledTimes(1);
    expect(events.filter(({ type }) => type === "session-closed")).toHaveLength(1);
  });

  it("waits for private and broadcast sends and suppresses late failures", async () => {
    const { connect, room, send, events } = roomFixture();
    const transport = await connect();
    const targeted = Promise.withResolvers<void>();
    const broadcast = Promise.withResolvers<void>();
    send.mockReturnValueOnce(targeted.promise).mockReturnValueOnce(broadcast.promise);
    const first = transport.sendTo("guest", "private");
    const second = transport.broadcast("public");
    const closing = transport.leave();
    try {
      await transport.sendTo("guest", "late");
      await transport.broadcast("late");
      expect(send).toHaveBeenCalledTimes(2);
      targeted.reject(new Error("Lost peer"));
      await first;
      expect(room.leave).not.toHaveBeenCalled();
      expect(events.map(({ type }) => type)).toEqual(["transport-connected"]);
    } finally {
      targeted.resolve();
      broadcast.resolve();
      await Promise.all([first, second, closing]);
    }
    expect(room.leave).toHaveBeenCalledTimes(1);
    expect(events.map(({ type }) => type)).toEqual(["transport-connected", "session-closed"]);
  });

  it("shares detached leave calls, drops subscriptions and ignores later sends", async () => {
    const { connect, room, send, messages, joins, leaves, errors, events } = roomFixture();
    const transport = await connect();
    const { leave } = transport;
    const closing = leave();
    expect(leave()).toBe(closing);
    await closing;
    await transport.leave();
    await transport.sendTo("guest", "ignored");
    await transport.broadcast("ignored");

    expect(send).not.toHaveBeenCalled();
    expect(room.leave).toHaveBeenCalledTimes(1);
    expect(messages.listeners.size).toBe(0);
    expect(joins.listeners.size).toBe(0);
    expect(leaves.listeners.size).toBe(0);
    expect(errors.listeners.size).toBe(0);
    expect(events.slice(1)).toEqual([
      { type: "session-closed", scope: "transport", roomCode: "PLAY23", timestamp: 42 },
    ]);
  });
});
