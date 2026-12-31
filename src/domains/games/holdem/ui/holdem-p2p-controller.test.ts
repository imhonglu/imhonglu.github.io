// @vitest-environment happy-dom
import { setImmediate } from "node:timers/promises";

import { describe, expect, it, onTestFinished, vi } from "vitest";

import { HoldemSoundEngine } from "../audio/holdem-sound-engine.ts";
import { MAX_SEATS } from "../constants/holdem.ts";
import { HoldemDiagnostics } from "../engine/holdem-diagnostics.ts";
import { generateNickname } from "../net/generate-nickname.ts";
import { GuestMatchSession } from "../net/guest-match-session.ts";
import { HostMatchSession } from "../net/host-match-session.ts";
import { parseHostToClientMessage } from "../net/parse-host-to-client-message.ts";
import { parseRoomCodeFromSearch } from "../net/parse-room-code-from-search.ts";
import { serializeP2pMessage } from "../net/serialize-p2p-message.ts";
import { MockP2pHub } from "../testing/mock-p2p-hub.ts";
import type { HoldemEvent, HoldemObserver } from "../types/observability.ts";
import type { P2pTransport } from "../types/p2p-transport.ts";
import { getHoldemLabels, type HoldemLocale } from "./get-holdem-labels.ts";
import {
  HoldemP2pController,
  type HoldemP2pControllerOptions,
  type HoldemP2pTable,
} from "./holdem-p2p-controller.ts";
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

  function dismiss(control: string) {
    if (control === "Escape") {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    } else if (control === "overlay") {
      ui.getStageOverlaySlot().click();
    } else {
      click(control);
    }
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

  /** 종료 카드가 경기 종료 문구와 구별되는 제목과 해당 사유를 함께 표시하는지 확인합니다. */
  function expectEndedCard(
    locale: HoldemLocale,
    titleKey: "title" | "endedTitle",
    messageKey: "roomFull" | "matchInProgress" | "hostDisconnected",
  ) {
    const { p2p, matchOver } = getHoldemLabels(locale);
    const ended = find("p2p-ended");
    const title = ended?.querySelector("h2")?.textContent;

    expect(title).toBe(p2p[titleKey]);
    expect(ended?.querySelector('[role="alert"]')?.textContent).toBe(p2p[messageKey]);
    expect(title).not.toBe(matchOver);
    expect(title).not.toBe(titleKey === "title" ? p2p.endedTitle : p2p.title);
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
    dismiss,
    input,
    editNickname,
    find,
    enter,
    expectEndedCard,
  };
}

/** 호스트가 게스트에게 실제로 보낸 알림을 전송 순서대로 읽습니다. */
function getGuestNoticeCodes(hub: MockP2pHub) {
  return hub.packets
    .filter(({ from, to }) => from === "host" && to === "guest")
    .map(({ payload }) => parseHostToClientMessage(payload))
    .filter((message) => message?.type === "notice")
    .map((notice) => notice.code);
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
  it("테이블의 필수 메서드와 진단 기록 함수만으로 경기를 시작하고 언어를 바꾼다", async () => {
    const toolbar = document.createElement("div");
    const overlay = document.createElement("div");
    const ui = {
      getToolbarExtraSlot: () => toolbar,
      getStageOverlaySlot: () => overlay,
      cancelPendingAudio: vi.fn<HoldemP2pTable["cancelPendingAudio"]>(),
      setLocale: vi.fn<HoldemP2pTable["setLocale"]>(),
      render: vi.fn<HoldemP2pTable["render"]>(),
    } satisfies HoldemP2pTable;
    const record = vi.fn<HoldemObserver>();
    const hub = new MockP2pHub();
    const controller = new HoldemP2pController({
      ui,
      labels,
      initialRoomCode: hub.roomCode,
      onModeChange: vi.fn<() => void>(),
      diagnostics: { record },
      generateCode: () => hub.roomCode,
      connectTransport: () => Promise.resolve(hub.connect("host")),
      rng: () => 0.25,
    });
    onTestFinished(() => controller.dispose());

    expect(ui.cancelPendingAudio).toHaveBeenCalled();
    overlay.querySelector<HTMLButtonElement>('[data-testid="holdem-create-room"]')?.click();
    await vi.waitFor(() =>
      expect(overlay.querySelector('[data-testid="holdem-p2p-room"]')).not.toBeNull(),
    );
    overlay.querySelector<HTMLButtonElement>('[data-testid="holdem-add-bot"]')?.click();
    overlay.querySelector<HTMLButtonElement>('[data-testid="holdem-start-match"]')?.click();

    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ type: "match-started", seatCount: 2 }),
    );
    expect(ui.render.mock.lastCall?.[2]).toMatchObject({
      isNewHandForced: true,
      canAdvanceHand: true,
    });
    expect(toolbar.querySelector('[data-testid="holdem-room-badge"]')?.textContent).toBe(
      "Host / PLAY23",
    );
    expect(overlay.childElementCount).toBe(0);

    expect(controller.setLocale("ko")).toBe(true);
    expect(ui.setLocale).toHaveBeenCalledWith("ko", { waitingMessage: null, statusMessage: null });
    expect(toolbar.querySelector('[data-testid="holdem-room-badge"]')?.textContent).toBe(
      "호스트 / PLAY23",
    );

    controller.dispose();
    expect(controller.setLocale("en")).toBe(false);
    expect(ui.setLocale).toHaveBeenCalledOnce();
  });

  it("초대 모드 전환에 실패하면 공유 테이블을 남기고 방의 두 슬롯과 리스너를 정리한다", () => {
    const container = document.createElement("div");
    const ui = new HoldemTableUi(container, {
      callbacks: {
        onAction: vi.fn<() => void>(),
        onNextHand: vi.fn<() => void>(),
        onNewMatch: vi.fn<() => void>(),
      },
    });
    onTestFinished(() => ui.dispose());
    const failure = new Error("Cannot pause solo match");
    const controls: { solo?: HTMLButtonElement | null } = {};
    const onModeChange = vi.fn<HoldemP2pControllerOptions["onModeChange"]>((mode) => {
      if (mode === "p2p") {
        controls.solo = ui.getToolbarExtraSlot().querySelector('[data-testid="holdem-mode-solo"]');
        throw failure;
      }
    });

    expect(() => {
      new HoldemP2pController({
        ui,
        labels,
        initialRoomCode: "PLAY23",
        onModeChange,
      });
    }).toThrow(failure);

    expect(container.contains(ui.getToolbarExtraSlot())).toBe(true);
    expect(ui.getToolbarExtraSlot().childElementCount).toBe(0);
    expect(ui.getStageOverlaySlot().childElementCount).toBe(0);
    expect(controls.solo).toBeInstanceOf(HTMLButtonElement);
    controls.solo?.click();
    expect(onModeChange).toHaveBeenCalledOnce();
  });

  it("경기 중 릴레이 경고를 받아도 호스트가 선택한 최대 금액으로 레이즈한다", async () => {
    const { hub, host } = await startHeadsUpMatch();
    const submit = vi.spyOn(host.controller, "submitAction");
    onTestFinished(() => submit.mockRestore());
    host.click("quick-max");
    const slider = host.container.querySelector<HTMLInputElement>(".holdem-slider");
    expect(slider?.value).toBe("1000");

    hub.fail("host", { code: "relay-failed", message: "Timeout" });

    expect(host.find("p2p-live-banner")?.textContent).toBe(labels.p2p.relayWarning);
    expect(host.container.querySelector(".holdem-slider")).toBe(slider);
    expect(slider?.value).toBe("1000");
    host.click("action-bet");
    expect(submit).toHaveBeenCalledWith({ type: "raise", amount: 1000 });
  });

  it("P2P 기본 안내에서 현재 차례인 플레이어만 강조한다", async () => {
    const { host, guest } = await startHeadsUpMatch();
    const turn = ".holdem-table--your-turn";
    const status = '.holdem-table [role="status"]';
    expect(host.container.querySelector(turn)).not.toBeNull();
    expect(host.container.querySelector(status)?.textContent).toBe(labels.yourTurn);
    expect(guest.container.querySelector(turn)).toBeNull();
    expect(guest.container.querySelector(status)?.textContent).toContain(labels.toAct);
    host.click("action-call");
    expect(host.container.querySelector(turn)).toBeNull();
    expect(host.container.querySelector(status)?.textContent).toContain(labels.toAct);
    expect(guest.container.querySelector(turn)).not.toBeNull();
    expect(guest.container.querySelector(status)?.textContent).toBe(labels.yourTurn);
  });

  it("한국어 경기에서 게스트가 나가면 퇴장 문구를 표시하고 영어로 전환하면 즉시 번역한다", async () => {
    const hub = new MockP2pHub();
    const host = mountPeer(hub, "host");
    const guest = mountPeer(hub, "guest", "?room=PLAY23");
    guest.editNickname("Bob");
    await host.enter();
    await guest.enter();
    host.click("add-bot");
    host.click("start-match");
    expect(host.controller.setLocale("ko")).toBe(true);

    hub.disconnect("guest");

    const status = () => host.container.querySelector(".holdem-status")?.textContent;
    expect(status()).toBe("Bob님이 테이블을 떠났습니다.");
    expect(host.controller.setLocale("en")).toBe(true);
    expect(status()).toBe("Bob left the table.");
  });

  it("남은 게스트의 퇴장 안내를 매번 번역하고 레이즈 입력과 포커스를 유지한다", async () => {
    const hub = new MockP2pHub();
    const host = mountPeer(hub, "host");
    const bob = mountPeer(hub, "bob", "?room=PLAY23");
    const guest = mountPeer(hub, "guest", "?room=PLAY23");
    host.click("mode-p2p");
    host.editNickname("Host");
    bob.editNickname("Bob");
    await host.enter();
    await bob.enter();
    await guest.enter();
    host.click("start-match");
    host.click("action-call");
    hub.disconnect("bob");
    await Promise.resolve();

    const status = () => guest.container.querySelector(".holdem-status")?.textContent;
    const messages = { ko: "Bob님이 테이블을 떠났습니다.", en: "Bob left the table." };
    expect(status()).toBe(messages.en);
    const slider = guest.container.querySelector<HTMLInputElement>(".holdem-slider");
    expect.assert(slider);
    slider.value = "240";
    slider.dispatchEvent(new Event("input"));
    slider.focus();
    expect(document.activeElement).toBe(slider);

    for (const locale of ["ko", "en", "ko", "en"] as const) {
      expect(guest.controller.setLocale(locale)).toBe(true);
      expect(status()).toBe(messages[locale]);
      const current = guest.container.querySelector<HTMLInputElement>(".holdem-slider");
      expect(current?.value).toBe("240");
      expect(document.activeElement).toBe(current);
    }

    guest.click("action-bet");
    expect(host.find("pot")?.textContent).toBe("Pot 270");
    expect(status()).toBe("To act - Host");
  });

  it("정산 후 게스트가 나가면 승리 연출을 유지하며 좌석에 퇴장을 바로 표시한다", async () => {
    const { hub, host, guest } = await startHeadsUpMatch();
    host.click("action-bet");
    guest.click("action-fold");
    const state = ".holdem-opponents .holdem-seat-state";
    const winner = host.container.querySelector(".holdem-seat--winner");
    expect(winner).not.toBeNull();
    expect(host.container.querySelector(state)?.textContent).toBe(labels.folded);

    hub.disconnect("guest");

    expect(host.container.querySelector(state)?.textContent).toBe(labels.sittingOut);
    expect(host.container.querySelector(".holdem-seat--winner")).toBe(winner);
  });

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
    expect(host.controller.setLocale("ko")).toBe(false);
    host.getLocationUrl.mockReturnValue("https://example.com/ko/holdem");
    await host.enter();
    const status = host.find("p2p-room")?.querySelector('[role="status"]');
    expect(status?.textContent).toBe(ko.needMorePlayers);
    expect(host.input("invite-url").value).toBe("https://example.com/ko/holdem?room=PLAY23");

    host.getLocationUrl.mockReturnValue("https://example.com/holdem?lang=en#local");
    expect(host.controller.setLocale("en")).toBe(false);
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
    expect(guest.controller.setLocale("ko")).toBe(false);
    expect(guest.find("p2p-ended")?.textContent).toContain(ko.hostDisconnected);
  });

  it("keeps setup feedback current during validation, connection and failure", async () => {
    const peer = mountPeer(new MockP2pHub(), "guest", "?room=PLAY23");
    const setup = peer.find("p2p-lobby");
    const code = peer.input("room-code-input");
    code.value = "12";
    peer.click("join-room");
    expect(peer.controller.setLocale("ko")).toBe(false);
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

  it("오류의 code와 message를 읽지 못해도 진단을 기록하고 설정 버튼을 복구한다", async () => {
    const guest = mountPeer(new MockP2pHub(), "guest", "?room=PLAY23");
    const failure = new Error();
    for (const key of ["code", "message"]) {
      Object.defineProperty(failure, key, {
        get() {
          throw new Error(`Cannot read ${key}`);
        },
      });
    }
    guest.connectTransport.mockRejectedValueOnce(failure);
    guest.click("join-room");

    await vi.waitFor(() =>
      expect(guest.diagnostics.getRecent()).toMatchObject([
        { type: "ui-notice", code: "connect-failed", message: "Unknown error" },
      ]),
    );
    expect(guest.container.querySelector('[role="alert"]')?.textContent).toBe(
      labels.p2p.connectFailed,
    );
    for (const id of ["create-room", "join-room"]) {
      expect(guest.find(id)?.hasAttribute("disabled")).toBe(false);
    }
  });

  it("상속한 연결 오류 코드를 조회하지 않고 원래 진단 메시지를 유지한다", async () => {
    const guest = mountPeer(new MockP2pHub(), "guest", "?room=PLAY23");
    const code = vi.fn<() => string>(() => "relay-failed");
    const failure = new Error("Offline");
    Object.setPrototypeOf(failure, Object.defineProperty(new Error(), "code", { get: code }));
    guest.connectTransport.mockRejectedValueOnce(failure);
    guest.click("join-room");

    await vi.waitFor(() => expect(guest.input("room-code-input").disabled).toBe(false));
    expect(code).not.toHaveBeenCalled();
    expect(guest.container.querySelector('[role="alert"]')?.textContent).toBe(
      labels.p2p.connectFailed,
    );
    expect(guest.diagnostics.getRecent()).toMatchObject([
      { code: "connect-failed", message: "Offline" },
    ]);
  });

  it("게스트 세션 초기화 실패 뒤 인사 전송이 거부되어도 오류 화면을 유지한다", async () => {
    const hub = new MockP2pHub();
    const guest = mountPeer(hub, "guest", "?room=PLAY23");
    const pending = Promise.withResolvers<void>();
    guest.connectTransport.mockResolvedValueOnce({
      ...hub.connect("guest"),
      onPeerJoin(handler) {
        handler("host");
        throw new Error("Subscription failed");
      },
      sendTo: () => pending.promise,
    });
    try {
      guest.click("join-room");
      await vi.waitFor(() =>
        expect(guest.diagnostics.getRecent().at(-1)).toMatchObject({ code: "connect-failed" }),
      );
      expect(hub.departures).toEqual(["guest"]);
    } finally {
      pending.reject(new Error("Late send failure"));
      await expect(pending.promise).rejects.toThrow("Late send failure");
    }

    expect(guest.diagnostics.getRecent().at(-1)).toMatchObject({ code: "connect-failed" });
    expect(guest.find("p2p-room")).toBeNull();
    expect(guest.find("p2p-lobby")?.querySelector('[role="alert"]')?.textContent).toBe(
      labels.p2p.connectFailed,
    );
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
    expect(host.find("p2p-disband-confirm")?.hasAttribute("hidden")).toBe(false);
    host.click("p2p-disband-confirm-action");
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

  it("같은 URL의 첫 복사가 뒤늦게 실패해도 두 번째 성공 표시와 포커스를 유지한다", async () => {
    const host = mountPeer(new MockP2pHub(), "host");
    await host.enter();
    const first = Promise.withResolvers<void>();
    host.copyText.mockReturnValueOnce(first.promise);
    try {
      host.click("lobby-copy");
      host.click("lobby-copy");
      await vi.waitFor(() => expect(host.find("lobby-copy")?.textContent).toBe(labels.p2p.copied));
    } finally {
      first.reject(new Error("Permission denied"));
      await expect(first.promise).rejects.toThrow("Permission denied");
    }

    expect(host.copyText.mock.calls).toEqual([[invitation], [invitation]]);
    expect(host.find("lobby-copy")?.textContent).toBe(labels.p2p.copied);
    expect(document.activeElement).not.toBe(host.input("invite-url"));
    expect(host.diagnostics.getRecent().at(-1)).toMatchObject({ code: "clipboard-fallback" });
  });

  it("같은 링크의 다음 복사가 대기 중이어도 이전 성공 표시는 제때 사라진다", async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const host = mountPeer(new MockP2pHub(), "host");
    await host.enter();
    host.click("lobby-copy");
    await vi.advanceTimersByTimeAsync(0);
    expect(host.find("lobby-copy")?.textContent).toBe(labels.p2p.copied);

    const second = Promise.withResolvers<void>();
    host.copyText.mockReturnValueOnce(second.promise);
    try {
      host.click("lobby-copy");
      await vi.advanceTimersByTimeAsync(1500);
      expect(host.find("lobby-copy")?.textContent).toBe(labels.p2p.copyInvite);
    } finally {
      second.resolve();
      await second.promise;
    }
    expect(host.find("lobby-copy")?.textContent).toBe(labels.p2p.copied);
  });

  it("호스트 연결이 끊긴 뒤 완료된 복사는 분리된 버튼과 타이머를 갱신하지 않는다", async () => {
    const hub = new MockP2pHub();
    const host = mountPeer(hub, "host");
    const guest = mountPeer(hub, "guest", "?room=PLAY23");
    await host.enter();
    await guest.enter();
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const button = guest.find("lobby-copy");
    guest.click("lobby-copy");
    await vi.advanceTimersByTimeAsync(0);
    expect(button?.textContent).toBe(labels.p2p.copied);
    const pending = Promise.withResolvers<void>();
    guest.copyText.mockReturnValueOnce(pending.promise);
    try {
      guest.click("lobby-copy");
      hub.disconnect("host");
      expect(guest.find("p2p-ended")?.textContent).toContain(labels.p2p.hostDisconnected);
      expect(button?.isConnected).toBe(false);
    } finally {
      pending.resolve();
      await pending.promise;
    }

    expect(button?.textContent).toBe(labels.p2p.copyInvite);
    expect(vi.getTimerCount()).toBe(0);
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

  it("연결 중 Escape로 취소하고 같은 방에 재입장하면 늦게 연결된 피어의 퇴장까지 기다린다", async () => {
    const hub = new MockP2pHub();
    const host = mountPeer(hub, "host");
    const transport = hub.connect("host");
    const connecting = Promise.withResolvers<P2pTransport>();
    const leaving = Promise.withResolvers<void>();
    const leave = vi.fn<P2pTransport["leave"]>(async () => {
      await leaving.promise;
      await transport.leave();
    });
    const first = { ...transport, leave };
    host.connectTransport.mockReturnValueOnce(connecting.promise);

    try {
      host.click("mode-p2p");
      host.click("create-room");
      expect(host.connectTransport).toHaveBeenCalledOnce();
      host.dismiss("Escape");
      expect(host.controller.getMode()).toBe("solo");

      host.click("mode-p2p");
      host.click("create-room");
      expect(host.connectTransport).toHaveBeenCalledOnce();

      connecting.resolve(first);
      await vi.waitFor(() => expect(leave).toHaveBeenCalledOnce());
      expect(host.connectTransport).toHaveBeenCalledOnce();
    } finally {
      connecting.resolve(first);
      leaving.resolve();
      await connecting.promise;
      await Promise.allSettled(leave.mock.results.map(({ value }) => value));
    }

    await vi.waitFor(() => expect(host.find("p2p-room")).not.toBeNull());
    expect(hub.departures).toEqual(["host"]);
    expect(host.connectTransport.mock.calls.map(([code]) => code)).toEqual(["PLAY23", "PLAY23"]);
  });

  it("같은 방의 이전 연결을 기다리던 재입장을 취소하면 퇴장 후에도 다시 연결하지 않는다", async () => {
    const hub = new MockP2pHub();
    const host = mountPeer(hub, "host");
    const transport = hub.connect("host");
    const connecting = Promise.withResolvers<P2pTransport>();
    const leaving = Promise.withResolvers<void>();
    const leave = vi.fn<P2pTransport["leave"]>(async () => {
      await leaving.promise;
      await transport.leave();
    });
    host.connectTransport.mockReturnValueOnce(connecting.promise);

    try {
      host.click("mode-p2p");
      host.click("create-room");
      host.dismiss("Escape");
      expect(host.controller.getMode()).toBe("solo");

      host.click("mode-p2p");
      host.click("create-room");
      expect(host.find("p2p-lobby")?.querySelector('[role="status"]')?.textContent).toBe(
        labels.p2p.connecting,
      );
      expect(host.connectTransport).toHaveBeenCalledOnce();
      host.dismiss("Escape");
      expect(host.controller.getMode()).toBe("solo");
    } finally {
      connecting.resolve({ ...transport, leave });
      leaving.resolve();
      await connecting.promise;
      await Promise.all(leave.mock.results.map(({ value }) => value));
    }

    // 퇴장 뒤 이전 연결을 기다리던 재입장 작업까지 실행되도록 합니다.
    await setImmediate();
    expect(hub.departures).toEqual(["host"]);
    expect(host.connectTransport).toHaveBeenCalledOnce();
    expect(host.controller.getMode()).toBe("solo");
    expect(host.find("p2p-room")).toBeNull();
    expect(host.find("p2p-lobby")).toBeNull();
  });

  it("같은 방에 즉시 재입장하면 이전 전송과 퇴장이 끝난 뒤 연결한다", async () => {
    const hub = new MockP2pHub();
    const host = mountPeer(hub, "host");
    const guest = mountPeer(hub, "guest", "?room=PLAY23");
    await host.enter();
    const transport = hub.connect("guest");
    const sending = Promise.withResolvers<void>();
    const leaving = Promise.withResolvers<void>();
    const sendTo = vi.fn<P2pTransport["sendTo"]>(() => sending.promise);
    const leave = vi.fn<P2pTransport["leave"]>(async () => {
      await leaving.promise;
      await transport.leave();
    });
    guest.connectTransport.mockResolvedValueOnce({ ...transport, sendTo, leave });
    try {
      await guest.enter();
      expect(sendTo).toHaveBeenCalledOnce();
      guest.click("lobby-leave");
      guest.click("join-room");
      expect(guest.connectTransport).toHaveBeenCalledOnce();
      expect(leave).not.toHaveBeenCalled();

      sending.resolve();
      await vi.waitFor(() => expect(leave).toHaveBeenCalledOnce());
      expect(guest.connectTransport).toHaveBeenCalledOnce();
    } finally {
      sending.resolve();
      leaving.resolve();
      await Promise.all([sending.promise, leaving.promise]);
    }

    await vi.waitFor(() => expect(guest.find("lobby-seats")?.children).toHaveLength(2));
    expect(hub.departures).toEqual(["guest"]);
    expect(guest.connectTransport.mock.calls.map(([code]) => code)).toEqual(["PLAY23", "PLAY23"]);
  });

  it.each([
    { cancel: "mode-solo", mode: "solo" },
    { cancel: "p2p-close", mode: "solo" },
    { cancel: "Escape", mode: "solo" },
    { cancel: "leave-room", mode: "p2p" },
    { cancel: "dispose", mode: "p2p" },
  ])(
    "연결 중 $cancel 이후 늦게 도착한 전송 객체를 한 번만 닫고 방을 열지 않는다",
    async ({ cancel, mode }) => {
      const hub = new MockP2pHub();
      const peer = mountPeer(hub, "host");
      const pending = Promise.withResolvers<P2pTransport>();
      const transport = hub.connect("late");
      const leave = vi.fn<P2pTransport["leave"]>(transport.leave);
      peer.connectTransport.mockReturnValueOnce(pending.promise);
      try {
        peer.click("mode-p2p");
        peer.click("create-room");
        expect(peer.connectTransport).toHaveBeenCalledOnce();
        expect(peer.find("p2p-lobby")?.querySelector('[role="status"]')?.textContent).toBe(
          labels.p2p.connecting,
        );
        if (cancel === "dispose") {
          peer.controller.dispose();
        } else {
          peer.dismiss(cancel);
        }
        expect(peer.onModeChange).toHaveBeenLastCalledWith(mode);
        expect(peer.find("p2p-lobby") !== null).toBe(cancel === "leave-room");
      } finally {
        pending.resolve({ ...transport, leave });
        await pending.promise;
      }

      expect(hub.departures).toEqual(["late"]);
      expect(peer.controller.getMode()).toBe(mode);
      expect(peer.find("p2p-room")).toBeNull();
      expect(peer.find("room-badge")).toBeNull();
      expect(peer.find("p2p-lobby") !== null).toBe(cancel === "leave-room");
      expect(peer.diagnostics.getRecent()).toEqual([]);
      peer.controller.dispose();
      expect(leave).toHaveBeenCalledOnce();
    },
  );

  it.each([
    ["p2p-room", "p2p-close"],
    ["p2p-room", "Escape"],
    ["p2p-ended", "p2p-close"],
    ["p2p-ended", "Escape"],
    ["p2p-ended", "overlay"],
  ])("게스트가 %s에서 %s로 닫으면 즉시 솔로로 돌아가고 세션을 정리한다", async (card, control) => {
    const hub = new MockP2pHub();
    const host = new HostMatchSession({
      transport: hub.connect("host"),
      hostName: "Host",
      onUpdate: () => {},
    });
    onTestFinished(() => host.close());
    const guest = mountPeer(hub, "guest", "?room=PLAY23");
    const close = vi.spyOn(GuestMatchSession.prototype, "close");
    onTestFinished(() => close.mockRestore());
    await guest.enter();
    expect(guest.find("lobby-seats")?.children).toHaveLength(2);
    if (card === "p2p-ended") {
      hub.disconnect("host");
    }
    expect(guest.find(card)?.textContent).toContain(
      card === "p2p-ended" ? labels.p2p.hostDisconnected : labels.p2p.waitingForHost,
    );
    expect(close).not.toHaveBeenCalled();

    guest.dismiss(control);

    expect(close).toHaveBeenCalledOnce();
    expect(guest.controller.getMode()).toBe("solo");
    expect(guest.onModeChange.mock.calls).toEqual([["p2p"], ["solo"]]);
    expect(guest.find("overlay")?.childElementCount).toBe(0);
    expect(guest.find("room-badge")).toBeNull();
    await vi.waitFor(() =>
      expect(guest.diagnostics.getRecent().at(-1)?.type).toBe("session-closed"),
    );
    expect(hub.departures).toEqual(["guest"]);
    guest.controller.dispose();
    expect(close).toHaveBeenCalledOnce();
  });

  it.each([
    { code: "room-full", message: "roomFull" },
    { code: "match-in-progress", message: "matchInProgress" },
  ] as const)(
    "$code 참가 거절 후 언어를 바꿔도 중립 제목과 거절 사유를 표시한다",
    async ({ code, message }) => {
      const hub = new MockP2pHub();
      const host = mountPeer(hub, "host");
      await host.enter();

      if (code === "room-full") {
        for (let seats = 1; seats < MAX_SEATS; seats++) {
          host.click("add-bot");
        }
      } else {
        host.click("add-bot");
        host.click("start-match");
      }

      const guest = mountPeer(hub, "guest", "?room=PLAY23");
      guest.click("join-room");
      await vi.waitFor(() => expect(guest.find("p2p-ended")).not.toBeNull());
      expect(getGuestNoticeCodes(hub)).toContain(code);
      guest.expectEndedCard("en", "title", message);
      guest.controller.setLocale("ko");
      guest.expectEndedCard("ko", "title", message);
      guest.controller.setLocale("en");
      guest.expectEndedCard("en", "title", message);
    },
  );

  it("경기 시작 전 로비를 해산하면 게스트에게 경기 종료와 구별되는 호스트 연결 종료 제목을 표시한다", async () => {
    const hub = new MockP2pHub();
    const host = mountPeer(hub, "host");
    const guest = mountPeer(hub, "guest", "?room=PLAY23");
    await host.enter();
    await guest.enter();
    expect(guest.find("lobby-seats")?.children).toHaveLength(2);

    host.click("lobby-leave");
    host.click("p2p-disband-confirm-action");
    await vi.waitFor(() => expect(guest.find("p2p-ended")).not.toBeNull());

    guest.expectEndedCard("en", "endedTitle", "hostDisconnected");
    guest.controller.setLocale("ko");
    guest.expectEndedCard("ko", "endedTitle", "hostDisconnected");
  });

  it("호스트가 나가기를 취소하면 연결을 유지하고 해산을 확인하면 게스트에게 알리고 P2P 설정으로 돌아간다", async () => {
    const hub = new MockP2pHub();
    const host = mountPeer(hub, "host");
    await host.enter();
    const guest = new GuestMatchSession({
      transport: hub.connect("guest"),
      playerName: "Guest",
      onUpdate: () => {},
    });
    onTestFinished(() => guest.close());

    host.click("lobby-leave");
    expect(host.find("p2p-disband-confirm")?.hasAttribute("hidden")).toBe(false);
    host.click("p2p-disband-cancel");
    expect(host.find("p2p-disband-confirm")?.hasAttribute("hidden")).toBe(true);
    expect(host.find("p2p-room")).not.toBeNull();
    expect(host.find("lobby-seats")?.children).toHaveLength(2);
    expect(guest.getSnapshot().connectionState).toBe("connected");
    expect(hub.departures).toEqual([]);
    expect(getGuestNoticeCodes(hub)).toEqual([]);

    host.click("lobby-leave");
    expect(host.find("p2p-disband-confirm")?.hasAttribute("hidden")).toBe(false);
    host.click("p2p-disband-confirm-action");
    expect(host.controller.getMode()).toBe("p2p");
    expect(host.find("p2p-room")).toBeNull();
    expect(host.find("p2p-lobby")).not.toBeNull();
    await vi.waitFor(() => expect(hub.departures).toEqual(["host"]));
    expect(getGuestNoticeCodes(hub)).toEqual(["host-closed"]);
    expect(guest.getSnapshot().connectionState).toBe("host-disconnected");
  });

  it("호스트는 로비 닫기를 취소할 수 있고 해산을 확인해야 게스트에게 알리고 솔로로 돌아간다", async () => {
    const hub = new MockP2pHub();
    const host = mountPeer(hub, "host");
    await host.enter();
    const guest = new GuestMatchSession({
      transport: hub.connect("guest"),
      playerName: "Guest",
      onUpdate: () => {},
    });
    onTestFinished(() => guest.close());
    const close = vi.spyOn(HostMatchSession.prototype, "close");
    onTestFinished(() => close.mockRestore());
    const confirm = host.find("p2p-disband-confirm");
    expect(confirm?.hasAttribute("hidden")).toBe(true);

    for (const [open, cancel] of [
      ["p2p-close", "Escape"],
      ["Escape", "p2p-disband-cancel"],
    ]) {
      host.dismiss(open);
      expect(confirm?.hasAttribute("hidden")).toBe(false);
      expect(close).not.toHaveBeenCalled();

      host.dismiss(cancel);
      expect(confirm?.hasAttribute("hidden")).toBe(true);
      expect(host.controller.getMode()).toBe("p2p");
      expect(host.find("lobby-seats")?.children).toHaveLength(2);
      expect(guest.getSnapshot().connectionState).toBe("connected");
      expect(close).not.toHaveBeenCalled();
      expect(hub.departures).toEqual([]);
    }

    host.click("p2p-close");
    expect(confirm?.hasAttribute("hidden")).toBe(false);
    host.click("p2p-disband-confirm-action");

    expect(close).toHaveBeenCalledOnce();
    expect(host.controller.getMode()).toBe("solo");
    expect(host.onModeChange.mock.calls).toEqual([["p2p"], ["solo"]]);
    expect(host.find("overlay")?.childElementCount).toBe(0);
    await vi.waitFor(() => expect(hub.departures).toEqual(["host"]));
    expect(getGuestNoticeCodes(hub)).toEqual(["host-closed"]);
    expect(guest.getSnapshot().connectionState).toBe("host-disconnected");
  });

  it("실패 알림 관찰자가 예외를 던져도 연결 재시도와 수동 복사, 퇴장을 마친다", async () => {
    const hub = new MockP2pHub();
    const host = mountPeer(hub, "host");
    host.onEvent.mockImplementation((event) => {
      if (event.type === "ui-notice") {
        throw new Error("Observer failed");
      }
    });
    host.connectTransport.mockRejectedValueOnce(new Error("Offline"));
    host.click("mode-p2p");
    host.click("create-room");
    await vi.waitFor(() =>
      expect(host.diagnostics.getRecent().at(-1)).toMatchObject({ code: "connect-failed" }),
    );
    expect(host.container.querySelector('[role="alert"]')?.textContent).toBe(
      labels.p2p.connectFailed,
    );
    expect(host.input("p2p-nickname").disabled).toBe(false);

    const transport = hub.connect("host");
    host.connectTransport.mockResolvedValueOnce({
      ...transport,
      leave: async () => {
        await transport.leave();
        throw new Error("Close failed");
      },
    });
    await host.enter();
    host.copyText.mockRejectedValueOnce(new Error("Permission denied"));
    host.click("lobby-copy");
    await vi.waitFor(() => expect(document.activeElement).toBe(host.input("invite-url")));
    expect(host.input("invite-url").selectionEnd).toBe(invitation.length);

    host.click("leave-room");
    expect(host.find("p2p-disband-confirm")?.hasAttribute("hidden")).toBe(false);
    host.click("p2p-disband-confirm-action");
    await vi.waitFor(() =>
      expect(host.diagnostics.getRecent().at(-1)).toMatchObject({ code: "close-failed" }),
    );
    expect(hub.departures).toEqual(["host"]);
    expect(host.input("p2p-nickname").disabled).toBe(false);
    expect(
      host.onEvent.mock.calls.flatMap(([event]) =>
        event.type === "ui-notice" ? [event.code] : [],
      ),
    ).toEqual(["connect-failed", "clipboard-fallback", "close-failed"]);
  });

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
    expect(peer.find("p2p-disband-confirm")?.hasAttribute("hidden")).toBe(false);
    peer.click("p2p-disband-confirm-action");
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
