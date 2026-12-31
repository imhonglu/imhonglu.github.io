import { describe, expect, it, onTestFinished, vi } from "vitest";

import type { P2pTransportError } from "../types/p2p-transport.ts";
import { MockP2pHub } from "./mock-p2p-hub.ts";
import type { MockWirePacket } from "./mock-p2p-hub.ts";

/** 각 구독 채널에 이벤트를 한 번씩 발생시킬 수 있는 방을 준비합니다. */
function subscriptionFixture() {
  const hub = new MockP2pHub();
  const transport = hub.connect("host");
  onTestFinished(transport.leave);
  const visit = () => {
    const guest = hub.connect("guest");
    guest.onPeerJoin(vi.fn());
    hub.disconnect("guest");
  };
  const emit = {
    onMessage: () => hub.send("guest", "host", "hello"),
    onPeerJoin: visit,
    onPeerLeave: visit,
    onError: () => hub.fail("host"),
  };
  return { transport, emit };
}

describe("MockP2pHub", () => {
  it.each(["onMessage", "onPeerJoin", "onPeerLeave", "onError"] as const)(
    "unsubscribes duplicate %s registrations independently",
    (channel) => {
      const { transport, emit } = subscriptionFixture();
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
    (channel) => {
      const { transport, emit } = subscriptionFixture();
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

  it("isolates queued packets and unsubscribes across connections with the same ID", () => {
    const hub = new MockP2pHub();
    const previous = hub.connect("host");
    onTestFinished(previous.leave);
    const handler = vi.fn<(payload: string, from: string) => void>();
    const stopPrevious = previous.onMessage(handler);

    hub.pauseDelivery();
    hub.send("guest", "host", "old");
    hub.disconnect("host");
    const current = hub.connect("host");
    onTestFinished(current.leave);
    current.onMessage(handler);

    hub.resumeDelivery();
    expect(handler).not.toHaveBeenCalled();

    stopPrevious();
    hub.send("guest", "host", "new");
    expect(handler).toHaveBeenCalledExactlyOnceWith("new", "guest");
  });

  it("removes only the failed join listener when replay throws", () => {
    const hub = new MockP2pHub();
    const host = hub.connect("host");
    onTestFinished(host.leave);
    const joined = vi.fn<(peerId: string) => void>();
    host.onPeerJoin(joined);
    const guest = hub.connect("guest");
    onTestFinished(guest.leave);
    const error = new Error("Replay failed");
    const failed = vi.fn<(peerId: string) => void>().mockImplementationOnce(() => {
      throw error;
    });

    expect(() => host.onPeerJoin(failed)).toThrow(error);
    guest.onPeerJoin(vi.fn());

    expect(failed).toHaveBeenCalledExactlyOnceWith("guest");
    expect(joined).toHaveBeenCalledExactlyOnceWith("guest");
  });

  it("keeps the first subscription when replaying the same handler fails", () => {
    const hub = new MockP2pHub();
    const host = hub.connect("host");
    onTestFinished(host.leave);
    const guest = hub.connect("guest");
    onTestFinished(guest.leave);
    const joined = vi.fn<(peerId: string) => void>();
    host.onPeerJoin(joined);
    const failure = new Error("Replay failed");
    joined.mockImplementationOnce(() => {
      throw failure;
    });

    expect(() => host.onPeerJoin(joined)).toThrow(failure);
    const other = hub.connect("other");
    onTestFinished(other.leave);
    other.onPeerJoin(vi.fn());
    expect(joined.mock.calls).toEqual([["guest"], ["guest"], ["other"]]);
  });

  it("reports the failed direct payload to its sender", async () => {
    const hub = new MockP2pHub();
    const host = hub.connect("host");
    onTestFinished(host.leave);
    const guest = hub.connect("guest");
    onTestFinished(guest.leave);
    const failure = new Error("Delivery failed");
    host.onMessage(() => {
      throw failure;
    });
    const failed = vi.fn<(error: P2pTransportError) => void>();
    guest.onError(failed);

    await guest.sendTo("host", "request");
    expect(failed).toHaveBeenCalledExactlyOnceWith({
      code: "send-failed",
      peerId: "host",
      payload: "request",
      message: failure.message,
      cause: failure,
    });
  });

  it("rejects a duplicate peer ID synchronously", () => {
    const hub = new MockP2pHub();
    const host = hub.connect("host");
    onTestFinished(host.leave);

    expect(() => hub.connect("host")).toThrow("Peer already connected.");
  });

  it("announces both peers and routes private and public packets without echoing", async () => {
    const hub = new MockP2pHub();
    const host = hub.connect("host");
    onTestFinished(host.leave);
    const hostJoined = vi.fn<(peerId: string) => void>();
    host.onPeerJoin(hostJoined);
    const guest = hub.connect("guest");
    onTestFinished(guest.leave);
    const guestJoined = vi.fn<(peerId: string) => void>();
    guest.onPeerJoin(guestJoined);

    expect(host.roomCode).toBe("PLAY23");
    expect(hostJoined).toHaveBeenCalledExactlyOnceWith("guest");
    expect(guestJoined).toHaveBeenCalledExactlyOnceWith("host");

    const received: MockWirePacket[] = [];
    for (const peer of [host, guest]) {
      peer.onMessage((payload, from) => {
        received.push({ from, to: peer.selfPeerId, payload });
      });
    }
    await guest.sendTo("host", "request");
    await host.broadcast("update");

    expect(received).toEqual([
      { from: "guest", to: "host", payload: "request" },
      { from: "host", to: "guest", payload: "update" },
    ]);
    expect(hub.packets).toEqual(received);
    expect(hub.broadcasts).toEqual(["update"]);
  });

  it("holds direct and broadcast messages in order until flushed or resumed", async () => {
    const hub = new MockP2pHub();
    const host = hub.connect("host");
    onTestFinished(host.leave);
    const guest = hub.connect("guest");
    onTestFinished(guest.leave);
    const received: string[] = [];
    guest.onMessage((payload) => {
      received.push(payload);
    });

    hub.pauseDelivery();
    await host.sendTo("guest", "first");
    await host.broadcast("second");
    expect(received).toEqual([]);

    hub.flushDelivery();
    expect(received).toEqual(["first", "second"]);
    await host.sendTo("guest", "third");
    expect(received).toEqual(["first", "second"]);

    hub.resumeDelivery();
    expect(received).toEqual(["first", "second", "third"]);
    await host.broadcast("fourth");
    expect(received).toEqual(["first", "second", "third", "fourth"]);
  });

  it("distinguishes errors, disconnects and voluntary departures across reconnects", async () => {
    const hub = new MockP2pHub({ roomCode: "TEST" });
    const host = hub.connect("host");
    onTestFinished(host.leave);
    const departed = vi.fn<(peerId: string) => void>();
    host.onPeerLeave(departed);
    const guest = hub.connect("guest");
    onTestFinished(guest.leave);
    const failed = vi.fn<(error: P2pTransportError) => void>();
    const stop = guest.onError(failed);
    hub.fail("guest");
    stop();
    hub.fail("guest", { code: "timeout", message: "Timeout" });
    expect(failed).toHaveBeenCalledExactlyOnceWith({ code: "offline", message: "Offline" });
    expect(departed).not.toHaveBeenCalled();

    hub.disconnect("guest");
    const { leave, roomCode } = hub.connect("guest");
    onTestFinished(leave);
    await guest.leave();
    expect(roomCode).toBe("TEST");
    expect(departed).toHaveBeenCalledExactlyOnceWith("guest");
    expect(hub.departures).toEqual([]);
    await leave();
    await leave();
    expect(departed).toHaveBeenCalledTimes(2);
    expect(hub.departures).toEqual(["guest"]);
  });
});
