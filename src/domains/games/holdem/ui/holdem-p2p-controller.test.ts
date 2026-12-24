// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { HoldemSoundEngine } from "../audio/holdem-sound-engine.ts";
import { HoldemDiagnostics } from "../engine/holdem-diagnostics.ts";
import { generateNickname } from "../net/generate-nickname.ts";
import { GuestMatchSession } from "../net/guest-match-session.ts";
import { HostMatchSession } from "../net/host-match-session.ts";
import { parseRoomCodeFromSearch } from "../net/parse-room-code-from-search.ts";
import { serializeP2pMessage } from "../net/serialize-p2p-message.ts";
import type { P2pTransport } from "../net/trystero-transport.ts";
import { MockP2pHub } from "../testing/mock-p2p-hub.ts";
import type { HoldemEvent, HoldemObserver } from "../types/observability.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";
import { HoldemP2pController, type HoldemP2pControllerOptions } from "./holdem-p2p-controller.ts";
import { HoldemTableUi } from "./holdem-table-ui.ts";

type Connect = NonNullable<HoldemP2pControllerOptions["connectTransport"]>;

const labels = getHoldemLabels("en");
const ko = getHoldemLabels("ko").p2p;
const invitation = "https://example.com/holdem?lang=en&room=PLAY23";

/** 포커스와 텍스트 선택을 확인할 수 있도록 실제 테이블을 DOM에 추가합니다. */
function mountPeer(
  hub: MockP2pHub,
  peerId: string,
  search = "",
  options: Pick<HoldemP2pControllerOptions, "speed" | "botDelayMs" | "rng" | "generateNickname"> = {
    botDelayMs: 100,
  },
) {
  const container = document.createElement("div");
  document.body.append(container);
  onTestFinished(() => container.remove());

  let controller: HoldemP2pController;
  const ui = new HoldemTableUi(container, {
    callbacks: {
      onAction: (action) => controller.submitAction(action),
      onNextHand: () => controller.nextHand(),
      onRematch: () => controller.rematch(),
      onReturnToLobby: () => controller.returnToLobby(),
      onNewMatch: vi.fn<() => void>(),
    },
  });
  onTestFinished(() => ui.dispose());

  const diagnostics = new HoldemDiagnostics();
  const onEvent = vi.fn<HoldemObserver>();
  const onModeChange = vi.fn<HoldemP2pControllerOptions["onModeChange"]>();
  const copyText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
  const getLocationUrl = vi.fn<() => string>(() => "https://example.com/holdem?lang=en#local");
  const connectTransport = vi.fn<Connect>((roomCode, { onEvent, now }) => {
    const transport = hub.connect(peerId);
    onEvent?.({
      scope: "transport",
      type: "transport-connected",
      roomCode,
      selfPeerId: peerId,
      timestamp: now?.() ?? 0,
    });
    return Promise.resolve(transport);
  });
  controller = new HoldemP2pController({
    ui,
    labels,
    initialRoomCode: parseRoomCodeFromSearch(search),
    onModeChange,
    diagnostics,
    onEvent,
    now: () => 42,
    rng: () => 0.99,
    ...options,
    generateCode: () => hub.roomCode,
    getLocationUrl,
    copyText,
    connectTransport,
  });
  onTestFinished(() => controller.dispose());

  function find(name: string) {
    return container.querySelector(`[data-testid="holdem-${name}"]`);
  }

  function click(name: string) {
    const button = find(name);
    if (button instanceof HTMLButtonElement && button.disabled === false) {
      button.click();
      return;
    }
    throw new Error(`Expected an enabled button for ${name}`);
  }

  function input(name: string) {
    const control = find(name);
    if (control instanceof HTMLInputElement) {
      return control;
    }
    throw new Error(`Missing input for ${name}`);
  }

  function editNickname(value: string) {
    const nickname = input("p2p-nickname");
    nickname.value = value;
    nickname.dispatchEvent(new Event("input"));
  }

  async function enter() {
    if (controller.getMode() === "solo") {
      click("mode-p2p");
    }
    click(peerId === "host" ? "create-room" : "join-room");
    await vi.waitFor(() => expect(find("p2p-room")).not.toBeNull());
  }

  return {
    container,
    ui,
    controller,
    connectTransport,
    getLocationUrl,
    copyText,
    diagnostics,
    onEvent,
    onModeChange,
    click,
    input,
    editNickname,
    find,
    enter,
  };
}

/** 버튼 위치의 플레이어가 올인 쇼다운에서 이기도록 헤즈업 경기의 카드를 나눕니다. */
async function startHeadsUpMatch() {
  const hub = new MockP2pHub();
  const host = mountPeer(hub, "host", "", { rng: () => 0.25 });
  const guest = mountPeer(hub, "guest", "?room=PLAY23");
  await host.enter();
  await guest.enter();
  host.click("start-match");
  return { hub, host, guest };
}

describe("HoldemP2pController", () => {
  it("컨트롤러를 생성할 때 기본 닉네임에 게임 난수를 쓰지 않는다", () => {
    let calls = 0;
    mountPeer(new MockP2pHub(), "host", "", { rng: () => (calls++ % 10) / 10 });

    expect(calls).toBe(0);
  });

  it("호스트의 기본 닉네임을 같은 뜻의 한국어로 바꾸고 두 참가자의 이름을 양쪽 로비에 표시한다", async () => {
    const hub = new MockP2pHub();
    const values = [0, 0, 0.425];
    const host = mountPeer(hub, "host", "", {
      generateNickname: () => generateNickname(() => values.shift() ?? 0.5),
    });
    const guest = mountPeer(hub, "guest", "?room=PLAY23", {
      generateNickname: () => generateNickname(() => 0.5),
    });
    host.click("mode-p2p");
    expect(host.input("room-code-input").value).toBe("");
    expect(host.input("p2p-nickname").value).toBe("GreatLion482");
    host.controller.setLocale("ko");
    expect(host.input("p2p-nickname").value).toBe("훌륭한사자482");
    expect(guest.input("p2p-nickname").value).toBe("ConfidentWhale550");

    await host.enter();
    await guest.enter();

    for (const peer of [host, guest]) {
      const names = peer.container.querySelectorAll(".holdem-p2p-name");
      expect(Array.from(names, (name) => name.textContent)).toEqual([
        "훌륭한사자482",
        "ConfidentWhale550",
      ]);
    }
  });

  it.each([
    { hostName: "지민", guestName: "Alice", expected: ["지민", "Alice"] },
    { hostName: "", guestName: "", expected: ["Host", "Guest"] },
  ])(
    "언어 전환 후에도 직접 입력하거나 비운 닉네임으로 좌석을 배정한다 ($expected)",
    async ({ hostName, guestName, expected }) => {
      const hub = new MockP2pHub();
      const host = mountPeer(hub, "host");
      const guest = mountPeer(hub, "guest", "?room=PLAY23");
      host.click("mode-p2p");
      host.editNickname(hostName);
      guest.editNickname(guestName);
      host.controller.setLocale("ko");
      guest.controller.setLocale("ko");

      await host.enter();
      await guest.enter();

      const names = host.container.querySelectorAll(".holdem-p2p-name");
      expect(Array.from(names, (name) => name.textContent)).toEqual(expected);
    },
  );

  it("refreshes the host lobby and invite URL without reopening the room", async () => {
    const hub = new MockP2pHub();
    const host = mountPeer(hub, "host");
    const close = vi.spyOn(HostMatchSession.prototype, "close");
    onTestFinished(() => close.mockRestore());
    host.controller.setLocale("ko");
    host.getLocationUrl.mockReturnValue("https://example.com/ko/holdem");
    await host.enter();
    const status = host.find("p2p-room")?.querySelector('[role="status"]');
    expect(status?.textContent).toBe(ko.needMorePlayers);
    expect(host.input("invite-url").value).toBe("https://example.com/ko/holdem?room=PLAY23");

    host.getLocationUrl.mockReturnValue("https://example.com/holdem?lang=en#local");
    host.controller.setLocale("en");
    expect(host.input("invite-url").value).toBe(invitation);
    expect(host.find("room-badge")?.textContent).toBe("Host / PLAY23");
    expect(status?.textContent).toBe(labels.p2p.needMorePlayers);
    expect(
      Array.from(host.container.querySelectorAll(".holdem-p2p-tag"), (tag) => tag.textContent),
    ).toEqual([labels.p2p.roleHost, labels.p2p.youBadge]);
    expect(host.connectTransport).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    expect(hub.departures).toEqual([]);
    host.click("add-bot");
    expect(host.find("lobby-seats")?.children).toHaveLength(2);
  });

  it("translates a live guest's waiting message and invite without interrupting play", async () => {
    const { hub, host, guest } = await startHeadsUpMatch();
    const close = vi.spyOn(GuestMatchSession.prototype, "close");
    onTestFinished(() => close.mockRestore());
    const render = vi.spyOn(guest.ui, "render");
    onTestFinished(() => render.mockRestore());
    guest.getLocationUrl.mockReturnValue("https://example.com/ko/holdem");
    guest.controller.setLocale("ko");
    host.click("action-fold");
    expect(guest.find("p2p-live-banner")?.textContent).toBe(ko.waitingForNextHand);
    guest.click("copy-invite");
    expect(guest.copyText).toHaveBeenCalledWith("https://example.com/ko/holdem?room=PLAY23");

    guest.getLocationUrl.mockReturnValue("https://example.com/holdem?lang=en#local");
    guest.controller.setLocale("en");
    expect(render.mock.lastCall?.[2]?.isTransitionEnabled).toBe(false);
    expect(guest.find("room-badge")?.textContent).toBe("Guest / PLAY23");
    expect(guest.find("p2p-live-banner")?.textContent).toBe(labels.p2p.waitingForNextHand);
    expect(guest.find("dock-status")?.textContent).toBe(labels.p2p.waitingForNextHand);
    guest.click("copy-invite");
    expect(guest.copyText).toHaveBeenLastCalledWith(invitation);
    expect(guest.connectTransport).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    expect(hub.departures).toEqual([]);
    host.click("next-hand");
    expect(guest.controller.submitAction({ type: "all-in" })).toBe(true);
    expect(host.find("action-call")).not.toBeNull();

    hub.disconnect("host");
    guest.controller.setLocale("ko");
    expect(guest.find("p2p-ended")?.textContent).toContain(ko.hostDisconnected);
  });

  it("keeps setup feedback current during validation, connection and failure", async () => {
    const peer = mountPeer(new MockP2pHub(), "guest", "?room=PLAY23");
    const setup = peer.find("p2p-lobby");
    const code = peer.input("room-code-input");
    code.value = "12";
    peer.click("join-room");
    peer.controller.setLocale("ko");
    expect(setup?.querySelector('[role="alert"]')?.textContent).toBe(ko.invalidRoomCode);
    expect(code.value).toBe("12");

    code.value = "PLAY23";
    peer.connectTransport.mockRejectedValueOnce({ code: "relay-failed" });
    peer.click("join-room");
    peer.controller.setLocale("en");
    expect(code.disabled).toBe(true);
    expect(setup?.querySelector('[role="status"]')?.textContent).toBe(labels.p2p.connecting);
    await vi.waitFor(() => expect(code.disabled).toBe(false));
    expect(setup?.querySelector('[role="alert"]')?.textContent).toBe(labels.p2p.relayWarning);
    peer.controller.setLocale("ko");
    expect(setup?.querySelector('[role="alert"]')?.textContent).toBe(ko.relayWarning);
    expect(peer.connectTransport).toHaveBeenCalledOnce();
  });

  it("uses the latest URL when a pending connection succeeds and ignores changes after disposal", async () => {
    const host = mountPeer(new MockP2pHub(), "host");
    host.click("mode-p2p");
    host.click("create-room");
    host.getLocationUrl.mockReturnValue("https://example.com/ko/holdem");
    host.controller.setLocale("ko");
    await vi.waitFor(() => expect(host.find("p2p-room")).not.toBeNull());
    expect(host.input("invite-url").value).toBe("https://example.com/ko/holdem?room=PLAY23");
    expect(host.find("room-badge")?.textContent).toBe("호스트 / PLAY23");
    expect(host.connectTransport).toHaveBeenCalledOnce();

    host.click("leave-room");
    host.controller.setLocale("en");
    expect(host.input("p2p-nickname").disabled).toBe(false);
    expect(host.find("p2p-room")).toBeNull();
    host.controller.dispose();
    host.controller.setLocale("ko");
    expect(host.find("p2p-lobby")).toBeNull();
  });

  it("updates guest notices and deals hand one to both peers on rematch", async () => {
    const { host, guest } = await startHeadsUpMatch();
    host.click("action-fold");
    expect(guest.find("dock-status")?.textContent).toBe(labels.p2p.waitingForNextHand);
    expect(guest.find("p2p-live-banner")?.textContent).toBe(labels.p2p.waitingForNextHand);

    host.click("next-hand");
    expect(guest.controller.submitAction({ type: "all-in" })).toBe(true);
    host.click("action-call");
    const dock = host.container.querySelector(".holdem-action-dock");
    expect(dock?.querySelector(".holdem-rematch")?.textContent).toBe(labels.rematch);
    expect(dock?.querySelector(".holdem-match-lobby")?.textContent).toBe(labels.p2p.returnToLobby);
    expect(guest.find("dock-status")?.textContent).toBe(labels.p2p.waitingForRematch);
    expect(guest.find("p2p-live-banner")?.textContent).toBe(labels.p2p.waitingForRematch);
    expect(guest.find("rematch")).toBeNull();
    expect(guest.find("match-lobby")).toBeNull();
    expect(guest.controller.rematch()).toBe(false);
    expect(guest.controller.returnToLobby()).toBe(false);

    host.click("rematch");
    for (const peer of [host, guest]) {
      expect(peer.container.querySelector(".holdem-hand")?.textContent).toBe("Hand #1");
      expect(peer.find("pot")?.textContent).toBe("Pot 30");
      expect(peer.find("match-summary")).toBeNull();
    }
    expect(guest.find("p2p-live-banner")?.textContent).toBe("");
    expect(host.find("action-call")).not.toBeNull();
  });

  it("returns both peers to the lobby from the host's match result", async () => {
    const { host, guest } = await startHeadsUpMatch();
    expect(host.controller.submitAction({ type: "all-in" })).toBe(true);
    guest.click("action-call");
    host.click("match-lobby");

    for (const peer of [host, guest]) {
      expect(peer.find("overlay")?.contains(peer.find("p2p-room"))).toBe(true);
      expect(peer.find("lobby-seats")?.children).toHaveLength(2);
    }
  });

  it("offers only lobby return when the host is the last connected seat", async () => {
    const { hub, host } = await startHeadsUpMatch();
    hub.disconnect("guest");
    expect(host.find("rematch")).toBeNull();
    expect(host.controller.rematch()).toBe(false);
    host.click("match-lobby");
    expect(host.find("lobby-seats")?.children).toHaveLength(1);
  });

  it("cancels queued audio on mode changes, lobby return and room exit", async () => {
    const cancel = vi.spyOn(HoldemSoundEngine.prototype, "cancelPending");
    onTestFinished(() => cancel.mockRestore());
    const peer = mountPeer(new MockP2pHub(), "host");
    await peer.enter();
    expect(cancel).toHaveBeenCalled();
    peer.click("add-bot");
    peer.click("start-match");
    for (const control of ["return-lobby", "start-match", "leave-room", "mode-solo"]) {
      cancel.mockClear();
      peer.click(control);
      expect(cancel).toHaveBeenCalled();
    }
  });

  it("uses the host speed without a fixed delay and reschedules an active bot", async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const peer = mountPeer(new MockP2pHub(), "host", "", { speed: "slow" });
    await peer.enter();
    peer.click("add-bot");
    peer.click("start-match");
    expect(peer.controller.submitAction({ type: "all-in" })).toBe(true);
    const botEvents = () => peer.diagnostics.getRecent().filter(({ type }) => type === "bot-acted");
    await vi.advanceTimersByTimeAsync(1400);
    expect(botEvents()).toHaveLength(0);
    peer.controller.setSpeed("fast");
    await vi.advanceTimersByTimeAsync(625);
    expect(botEvents()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(botEvents()).toHaveLength(1);
  });

  it("prefills an invitation without joining and rejects invalid codes locally", () => {
    const peer = mountPeer(new MockP2pHub(), "guest", "?room=PLAY23");
    expect(peer.controller.getMode()).toBe("p2p");
    expect(peer.find("mode-p2p")?.getAttribute("aria-pressed")).toBe("true");
    expect(peer.diagnostics.getRecent()).toEqual([]);
    expect(peer.onEvent).not.toHaveBeenCalled();
    const code = peer.input("room-code-input");
    expect(code.value).toBe("PLAY23");
    expect(peer.connectTransport).not.toHaveBeenCalled();

    code.value = "12";
    peer.click("join-room");
    expect(peer.container.querySelector('[role="alert"]')?.textContent).toBe(
      labels.p2p.invalidRoomCode,
    );
    expect(peer.connectTransport).not.toHaveBeenCalled();
  });

  it("초대 URL이 바뀌면 복사 성공 표시를 즉시 지운다", async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const host = mountPeer(new MockP2pHub(), "host");
    await host.enter();
    host.click("lobby-copy");
    await vi.advanceTimersByTimeAsync(0);
    expect(host.find("lobby-copy")?.textContent).toBe(labels.p2p.copied);

    host.getLocationUrl.mockReturnValue("https://example.com/ko/holdem");
    host.controller.setLocale("ko");

    expect(host.input("invite-url").value).toBe("https://example.com/ko/holdem?room=PLAY23");
    expect(host.find("lobby-copy")?.textContent).toBe(ko.copyInvite);
    expect(host.find("copy-invite")?.textContent).toBe(ko.copyInvite);
  });

  it("이전 초대 URL의 복사가 늦게 완료되어도 새 URL에 성공을 표시하지 않는다", async () => {
    const host = mountPeer(new MockP2pHub(), "host");
    await host.enter();
    const pending = Promise.withResolvers<void>();
    host.copyText.mockReturnValueOnce(pending.promise);
    try {
      host.click("lobby-copy");
      host.getLocationUrl.mockReturnValue("https://example.com/ko/holdem");
      host.controller.setLocale("ko");
    } finally {
      pending.resolve();
      await pending.promise;
    }

    expect(host.copyText).toHaveBeenCalledWith(invitation);
    expect(host.input("invite-url").value).toBe("https://example.com/ko/holdem?room=PLAY23");
    expect(host.find("lobby-copy")?.textContent).toBe(ko.copyInvite);
    expect(host.find("copy-invite")?.textContent).toBe(ko.copyInvite);
  });

  it("초대 URL이 원래대로 돌아와도 이전 복사 실패는 진단만 남기고 입력을 선택하지 않는다", async () => {
    const host = mountPeer(new MockP2pHub(), "host");
    await host.enter();
    const pending = Promise.withResolvers<void>();
    host.copyText.mockReturnValueOnce(pending.promise);
    try {
      host.click("lobby-copy");
      host.getLocationUrl.mockReturnValueOnce("https://example.com/ko/holdem");
      host.controller.setLocale("ko");
      host.controller.setLocale("en");
    } finally {
      pending.reject(new Error("Permission denied"));
      await expect(pending.promise).rejects.toThrow("Permission denied");
    }

    expect(host.input("invite-url").value).toBe(invitation);
    expect(document.activeElement).not.toBe(host.input("invite-url"));
    expect(host.diagnostics.getRecent().at(-1)).toMatchObject({ code: "clipboard-fallback" });
  });

  it("copies the invite for 1500 ms and selects the link on clipboard failure", async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const peer = mountPeer(new MockP2pHub(), "host");
    await peer.enter();
    expect(peer.find("lobby-room-code")?.textContent).toBe("PLAY23");
    const url = peer.input("invite-url");
    expect(url.readOnly).toBe(true);
    expect(url.value).toBe(invitation);
    peer.click("lobby-copy");
    await vi.advanceTimersByTimeAsync(0);
    expect(peer.copyText).toHaveBeenCalledWith(invitation);
    expect(peer.find("lobby-copy")?.textContent).toBe("Copied");
    await vi.advanceTimersByTimeAsync(1499);
    expect(peer.find("lobby-copy")?.textContent).toBe("Copied");
    await vi.advanceTimersByTimeAsync(1);
    expect(peer.find("lobby-copy")?.textContent).toBe("Copy Link");

    peer.copyText.mockRejectedValueOnce(new Error("Permission denied"));
    peer.click("copy-invite");
    await vi.advanceTimersByTimeAsync(0);
    expect(document.activeElement).toBe(url);
    expect(url.selectionStart).toBe(0);
    expect(url.selectionEnd).toBe(invitation.length);
    expect(peer.diagnostics.getRecent().at(-1)).toMatchObject({
      type: "ui-notice",
      scope: "ui",
      timestamp: 42,
      code: "clipboard-fallback",
      message: "Permission denied",
    });
    expect(peer.onEvent).toHaveBeenLastCalledWith(peer.diagnostics.getRecent().at(-1));
  });

  it.each(["mode-solo", "leave-room", "dispose"])(
    "leaves a transport that resolves after %s without creating a session",
    async (cancel) => {
      const hub = new MockP2pHub();
      const peer = mountPeer(hub, "host");
      const pending = Promise.withResolvers<P2pTransport>();
      peer.connectTransport.mockReturnValueOnce(pending.promise);
      peer.click("mode-p2p");
      peer.click("create-room");
      expect(peer.connectTransport).toHaveBeenCalledOnce();
      if (cancel === "dispose") {
        peer.controller.dispose();
      } else {
        peer.click(cancel);
      }

      pending.resolve(hub.connect("late"));
      await pending.promise;
      expect(hub.departures).toEqual(["late"]);
      expect(peer.find("p2p-room")).toBeNull();
      expect(peer.find("room-badge")).toBeNull();
      expect(peer.find("p2p-lobby") !== null).toBe(cancel === "leave-room");
      expect(peer.diagnostics.getRecent()).toEqual([]);
    },
  );

  it("reports failed connections and failed cleanup of a cancelled attempt", async () => {
    const hub = new MockP2pHub();
    const peer = mountPeer(hub, "host");
    peer.connectTransport.mockRejectedValueOnce(new Error("Offline"));
    peer.click("mode-p2p");
    peer.click("create-room");
    await vi.waitFor(() => {
      expect(peer.container.querySelector('[role="alert"]')?.textContent).toBe(
        labels.p2p.connectFailed,
      );
    });
    expect(peer.diagnostics.getRecent()).toMatchObject([
      { scope: "ui", type: "ui-notice", code: "connect-failed", message: "Offline" },
    ]);

    const transport = hub.connect("late");
    const leave = vi.fn<() => Promise<void>>(async () => {
      await transport.leave();
      throw new Error("Leave failed");
    });
    peer.connectTransport.mockResolvedValueOnce({ ...transport, leave });
    peer.click("create-room");
    peer.click("leave-room");
    await vi.waitFor(() => {
      expect(peer.diagnostics.getRecent().at(-1)).toMatchObject({
        type: "ui-notice",
        code: "close-failed",
        message: "Leave failed",
      });
    });
    expect(leave).toHaveBeenCalledOnce();
    expect(peer.find("p2p-room")).toBeNull();
  });

  it("reports a session close failure once after repeated disposal", async () => {
    const hub = new MockP2pHub();
    const peer = mountPeer(hub, "host");
    const transport = hub.connect("host");
    peer.connectTransport.mockResolvedValueOnce({
      ...transport,
      leave: async () => {
        await transport.leave();
        throw new Error("Close failed");
      },
    });
    await peer.enter();
    peer.controller.dispose();
    peer.controller.dispose();
    await vi.waitFor(() => {
      expect(peer.onEvent).toHaveBeenCalledWith(
        expect.objectContaining({ code: "close-failed", message: "Close failed" }),
      );
    });
    expect(hub.departures).toEqual(["host"]);
    expect(peer.diagnostics.getRecent().map(({ type }) => type)).toEqual([
      "session-closed",
      "ui-notice",
    ]);
  });

  it("전송 오류를 기록한 뒤 관찰자에게 전달하고 화면에는 번역된 경고만 표시한다", async () => {
    const hub = new MockP2pHub();
    const peer = mountPeer(hub, "host");
    const observed: { event: HoldemEvent; latest: HoldemEvent | undefined }[] = [];
    peer.onEvent.mockImplementation((event) => {
      observed.push({ event, latest: peer.diagnostics.getRecent().at(-1) });
    });
    await peer.enter();
    hub.fail("host", { code: "relay-failed", message: "Timeout", peerId: "guest" });
    const alert = peer.container.querySelector('[role="alert"]');
    expect(alert?.textContent).toBe(labels.p2p.relayWarning);
    hub.fail("host", { code: "send-failed", message: "Delivery error" });
    expect(alert?.textContent).toBe(labels.p2p.sendWarning);
    expect(peer.container.textContent).not.toContain("Delivery error");
    expect(peer.container.textContent).not.toContain("transport-error");
    hub.fail("host");
    expect(alert?.textContent).toBe(labels.p2p.connectFailed);
    const events = peer.diagnostics.getRecent();
    expect(events).toMatchObject([
      { type: "transport-connected" },
      { type: "transport-error", code: "relay-failed", peerId: "guest" },
      { type: "transport-error", code: "send-failed", message: "Delivery error" },
      { type: "transport-error", code: "offline" },
    ]);
    expect(observed.map(({ event }) => event)).toEqual(events);

    for (const { event, latest } of observed) {
      expect(latest).toBe(event);
    }
  });

  it("lets the host manage bots and stops pending bot turns on return to the lobby", async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const peer = mountPeer(new MockP2pHub(), "host");
    await peer.enter();
    expect(peer.find("start-match")?.hasAttribute("disabled")).toBe(true);
    peer.click("add-bot");
    expect(peer.find("lobby-seats")?.children).toHaveLength(2);
    peer.click("remove-bot");
    expect(peer.find("lobby-seats")?.children).toHaveLength(1);
    peer.click("add-bot");
    peer.click("start-match");
    peer.click("action-call");
    await vi.advanceTimersByTimeAsync(99);
    expect(peer.diagnostics.getRecent().at(-1)?.type).toBe("action-applied");
    peer.click("return-lobby");
    await vi.advanceTimersByTimeAsync(100);
    expect(peer.diagnostics.getRecent().some(({ type }) => type === "bot-acted")).toBe(false);
    expect(peer.find("lobby-seats")?.children).toHaveLength(2);
    peer.click("lobby-leave");
    expect(peer.find("p2p-lobby")).not.toBeNull();
  });

  it("synchronizes two private tables, live notices and host departure", async () => {
    const hub = new MockP2pHub();
    const host = mountPeer(hub, "host");
    const guest = mountPeer(hub, "guest", "?room=PLAY23");
    host.click("mode-p2p");
    const hostName = host.input("p2p-nickname").value;
    await host.enter();
    guest.editNickname("Alice");
    await guest.enter();
    const peers = [host, guest];
    for (const peer of peers) {
      expect(peer.find("lobby-seats")?.children).toHaveLength(2);
      expect(peer.find("lobby-seats")?.textContent).toContain("Alice");
    }

    host.click("start-match");
    for (const peer of peers) {
      expect(peer.find("overlay")?.childElementCount).toBe(0);
      expect(
        peer.container.querySelectorAll(".holdem-player .holdem-card:not(.holdem-card--back)"),
      ).toHaveLength(2);
      expect(peer.container.querySelectorAll(".holdem-opponents .holdem-card--back")).toHaveLength(
        2,
      );
      expect(peer.container.querySelectorAll(".holdem-hole .holdem-card")).toHaveLength(4);
      expect(peer.find("pot")?.textContent).toBe("Pot 30");
      expect(peer.container.querySelector(".holdem-seat--active .holdem-name")?.textContent).toBe(
        hostName,
      );
    }
    expect(host.container.querySelector(".holdem-player .holdem-hole")?.textContent).toBe("35");
    expect(guest.container.querySelector(".holdem-player .holdem-hole")?.textContent).toBe("24");

    hub.send(
      "guest",
      "host",
      serializeP2pMessage({
        type: "action",
        handNumber: 1,
        actionSeq: 1,
        action: { type: "check" },
      }),
    );
    expect(guest.find("p2p-live-banner")?.textContent).toBe(labels.p2p.notYourTurnNotice);
    host.click("action-call");
    expect(guest.find("p2p-live-banner")?.textContent).toBe("");
    for (const peer of peers) {
      expect(peer.find("pot")?.textContent).toBe("Pot 40");
      expect(peer.container.querySelector(".holdem-seat--active .holdem-name")?.textContent).toBe(
        "Alice",
      );
    }
    hub.send(
      "guest",
      "host",
      serializeP2pMessage({
        type: "action",
        handNumber: 1,
        actionSeq: 2,
        action: { type: "call" },
      }),
    );
    expect(guest.find("p2p-live-banner")?.textContent).toBe(labels.p2p.actionRejectedNotice);
    guest.click("action-bet");
    for (const peer of peers) {
      expect(peer.find("pot")?.textContent).toBe("Pot 60");
      expect(peer.container.querySelector(".holdem-seat--active .holdem-name")?.textContent).toBe(
        hostName,
      );
    }
    host.click("action-call");
    for (const peer of peers) {
      expect(peer.find("street")?.textContent).toBe("Flop");
      expect(peer.find("pot")?.textContent).toBe("Pot 80");
    }

    hub.fail("guest", { code: "peer-connect-failed", message: "ICE failed" });
    expect(guest.find("p2p-live-banner")?.textContent).toBe(labels.p2p.peerConnectWarning);
    expect(guest.diagnostics.getRecent().at(-1)).toMatchObject({
      scope: "guest",
      type: "transport-error",
      code: "peer-connect-failed",
    });
    expect(guest.find("overlay")?.childElementCount).toBe(0);
    guest.click("action-check");
    expect(host.find("action-check")).not.toBeNull();

    host.controller.dispose();
    await vi.waitFor(() =>
      expect(guest.find("p2p-ended")?.textContent).toContain(labels.p2p.hostDisconnected),
    );
    guest.click("back-solo");
    expect(guest.controller.getMode()).toBe("solo");
    expect(guest.onModeChange).toHaveBeenLastCalledWith("solo");
    expect(guest.find("overlay")?.childElementCount).toBe(0);

    for (const peer of peers) {
      await vi.waitFor(() =>
        expect(peer.diagnostics.getRecent().at(-1)?.type).toBe("session-closed"),
      );
      const events = peer.diagnostics.getRecent();
      expect(events[0]).toMatchObject({
        scope: "transport",
        type: "transport-connected",
        roomCode: "PLAY23",
      });
      expect(events).toEqual(peer.onEvent.mock.calls.map(([event]) => event));
      for (const event of events) {
        expect(event.timestamp).toBe(42);
        expect(JSON.stringify(event)).not.toMatch(/"deck"|"holeCards"/);
      }
    }
  });
});
