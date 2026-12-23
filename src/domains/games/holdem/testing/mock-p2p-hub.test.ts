import { describe, expect, it, onTestFinished, vi } from "vitest";

import type { P2pTransportError } from "../net/trystero-transport.ts";
import { MockP2pHub } from "./mock-p2p-hub.ts";
import type { MockWirePacket } from "./mock-p2p-hub.ts";

describe("MockP2pHub", () => {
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
