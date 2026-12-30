// @vitest-environment happy-dom
// cspell:words allin describedby
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { HOLDEM_STORAGE_KEYS } from "../constants/pacing.ts";
import { HoldemDiagnostics } from "../engine/holdem-diagnostics.ts";
import { SoloMatchSession } from "../engine/solo-match-session.ts";
import { generateNickname } from "../net/generate-nickname.ts";
import { HostMatchSession } from "../net/host-match-session.ts";
import { createSoundPlayer } from "../testing/create-sound-player.ts";
import { MockP2pHub } from "../testing/mock-p2p-hub.ts";
import type { HoldemEvent } from "../types/observability.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";
import { HoldemP2pController } from "./holdem-p2p-controller.ts";
import { HoldemTableUi } from "./holdem-table-ui.ts";
import { HoldemTermTooltip } from "./holdem-term-tooltip.ts";
import type { HoldemMountOptions } from "./mount-holdem.ts";
import { mountHoldem } from "./mount-holdem.ts";

const botDelayMs = 100;

/** 초대 링크로 진입한 뒤 테스트가 끝나면 원래 주소와 방문 기록 상태를 복원합니다. */
function openInvitation(search = "?room=PLAY23&source=qr") {
  const originalUrl = window.location.href;
  const originalState: unknown = window.history.state;
  onTestFinished(() => window.history.replaceState(originalState, "", originalUrl));

  const state = { entry: "invitation" };
  window.history.replaceState(state, "", `/games/holdem/${search}#table`);

  return { href: window.location.href, state };
}

/** 테스트가 끝나면 홀덤 설정만 원래 값으로 되돌립니다. */
function isolatePreferences() {
  for (const key of Object.values(HOLDEM_STORAGE_KEYS)) {
    const saved = window.localStorage.getItem(key);
    onTestFinished(() => {
      if (saved === null) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, saved);
      }
    });
    window.localStorage.removeItem(key);
  }
}

/** 기본 덱 순서에서는 봇이 첫 올인에 폴드하도록 테이블을 준비합니다. */
function mountTable(options: Omit<HoldemMountOptions, "onEvent"> = {}) {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });

  const container = document.createElement("div");
  const events: HoldemEvent[] = [];
  const dispose = mountHoldem(container, {
    locale: "en",
    botDelayMs,
    rng: () => 0.99,
    ...options,
    onEvent: (event) => events.push(event),
  });
  onTestFinished(dispose);

  function click(selector: string) {
    const button = container.querySelector(selector);

    if (!(button instanceof HTMLButtonElement)) {
      throw new Error(`Missing button ${selector}`);
    }

    if (button.disabled) {
      throw new Error(`Disabled button ${selector}`);
    }

    button.click();
  }

  async function startHostMatch() {
    click(".holdem-create-room");
    await vi.waitUntil(() => container.querySelector(".holdem-add-bot"));
    click(".holdem-add-bot");
    click(".holdem-start-match");
  }

  return { container, events, dispose, click, startHostMatch };
}

/** 페이지에서 받은 언어 변경 알림을 재현하고 구독 해제 여부를 확인합니다. */
function mountLocalizedTable(
  options: Omit<HoldemMountOptions, "onEvent" | "subscribeLocale"> = {},
) {
  const unsubscribe = vi.fn<() => void>();
  const subscribeLocale = vi.fn<NonNullable<HoldemMountOptions["subscribeLocale"]>>(
    () => unsubscribe,
  );
  const table = mountTable({ ...options, subscribeLocale });
  expect(subscribeLocale).toHaveBeenCalledOnce();
  const [[changeLocale]] = subscribeLocale.mock.calls;

  return { ...table, changeLocale, unsubscribe };
}

function playerCardLabels(container: HTMLElement) {
  return Array.from(container.querySelectorAll(".holdem-player .holdem-card"), (card) =>
    card.getAttribute("aria-label"),
  );
}

/** 두 명이 참가한 매치에서 봇이 첫 올인에 콜하고 쇼다운에서 승리합니다. */
async function finishMatch(mode: "solo" | "host") {
  const hub = new MockP2pHub();
  const table = mountTable({
    rng: () => 0.38,
    generateCode: () => hub.roomCode,
    connectTransport: () => Promise.resolve(hub.connect("host")),
  });

  if (mode === "host") {
    table.click(".holdem-mode-p2p");
    await table.startHostMatch();
  }

  table.click(".holdem-action-allin");
  await vi.advanceTimersByTimeAsync(botDelayMs);
  expect(table.container.querySelector(".holdem-match-over")).not.toBeNull();

  return table;
}

describe("mountHoldem", () => {
  it("persists speed and sound and restores them on the next mount", () => {
    isolatePreferences();
    const first = mountTable();
    first.click(".holdem-speed-fast");
    first.click(".holdem-sound-toggle");
    expect(window.localStorage.getItem(HOLDEM_STORAGE_KEYS.speed)).toBe("fast");
    expect(window.localStorage.getItem(HOLDEM_STORAGE_KEYS.muted)).toBe("1");
    first.dispose();

    const second = mountTable();
    expect(second.container.querySelector(".holdem-speed-fast")?.getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(second.container.querySelector(".holdem-sound-toggle")?.textContent).toBe("Muted");
    second.click(".holdem-sound-toggle");
    expect(window.localStorage.getItem(HOLDEM_STORAGE_KEYS.muted)).toBe("0");
  });

  it("enables hints and the tracker by default and saves each preference independently", () => {
    isolatePreferences();
    const first = mountTable();
    expect(first.container.querySelector(".holdem-hand-badge")).not.toBeNull();
    expect(first.container.querySelector(".holdem-tracker")).not.toBeNull();
    first.click(".holdem-hint-toggle");
    expect(window.localStorage.getItem("holdem:hint")).toBe("0");
    expect(window.localStorage.getItem("holdem:tracker")).toBeNull();
    first.click(".holdem-tracker-toggle");
    expect(window.localStorage.getItem("holdem:tracker")).toBe("0");
    first.dispose();

    const second = mountTable();
    expect(second.container.querySelector(".holdem-hand-badge, .holdem-tracker")).toBeNull();
    second.click(".holdem-tracker-toggle");
    expect(window.localStorage.getItem("holdem:tracker")).toBe("1");
    expect(window.localStorage.getItem("holdem:hint")).toBe("0");
    second.click(".holdem-hint-toggle");
    expect(window.localStorage.getItem("holdem:hint")).toBe("1");
  });

  it("accepts stored false, defaults unknown values to on and prioritizes explicit options", () => {
    isolatePreferences();
    window.localStorage.setItem("holdem:hint", "false");
    window.localStorage.setItem("holdem:tracker", "unknown");
    const first = mountTable();
    expect(first.container.querySelector(".holdem-hand-badge")).toBeNull();
    expect(first.container.querySelector(".holdem-tracker")).not.toBeNull();
    first.dispose();

    const { container } = mountTable({
      isHintInitiallyEnabled: true,
      isTrackerInitiallyVisible: false,
    });
    expect(container.querySelector(".holdem-hand-badge")).not.toBeNull();
    expect(container.querySelector(".holdem-tracker")).toBeNull();
  });

  it.each([
    { stored: "true", expected: "Muted" },
    { stored: "false", expected: "Sound on" },
    { stored: "unknown", expected: "Sound on" },
  ])("reads mute value $stored and ignores an invalid speed", ({ stored, expected }) => {
    isolatePreferences();
    window.localStorage.setItem(HOLDEM_STORAGE_KEYS.speed, "unknown");
    window.localStorage.setItem(HOLDEM_STORAGE_KEYS.muted, stored);
    const { container } = mountTable();
    expect(container.querySelector(".holdem-app")?.getAttribute("data-speed")).toBe("normal");
    expect(container.querySelector(".holdem-sound-toggle")?.textContent).toBe(expected);
  });

  it("prefers explicit options and reschedules the pending solo bot at the selected speed", async () => {
    isolatePreferences();
    window.localStorage.setItem(HOLDEM_STORAGE_KEYS.speed, "fast");
    window.localStorage.setItem(HOLDEM_STORAGE_KEYS.muted, "1");
    window.localStorage.setItem(HOLDEM_STORAGE_KEYS.hint, "1");
    const sound = createSoundPlayer({ isInitiallyMuted: true });
    const { container, click, events } = mountTable({
      initialSpeed: "slow",
      isInitiallyMuted: false,
      isHintInitiallyEnabled: false,
      sound,
      botDelayMs: undefined,
      rng: () => 0.5,
    });
    expect(sound.isMuted()).toBe(false);
    expect(container.querySelector(".holdem-hand-badge")).toBeNull();
    expect(container.querySelector(".holdem-sound-toggle")?.textContent).toBe("Sound on");
    click(".holdem-action-allin");
    await vi.advanceTimersByTimeAsync(1400);
    expect(events.at(-1)?.type).toBe("action-applied");
    click(".holdem-speed-fast");
    await vi.advanceTimersByTimeAsync(559);
    expect(events.at(-1)?.type).toBe("action-applied");
    await vi.advanceTimersByTimeAsync(1);
    expect(events[2]?.type).toBe("bot-acted");
  });

  it("retains the maximum raise through preference changes on the opening turn", () => {
    isolatePreferences();
    const { container, click } = mountTable({ locale: "ko" });
    const amount = () => container.querySelector<HTMLInputElement>(".holdem-slider")?.value;
    expect(amount()).toBe("40");
    click(".holdem-quick-max");
    click(".holdem-hint-toggle");
    click(".holdem-tracker-toggle");
    expect(amount()).toBe("1000");

    for (const speed of ["slow", "fast"]) {
      click(`.holdem-speed-${speed}`);
      expect(container.querySelector(".holdem-app")?.getAttribute("data-speed")).toBe(speed);
      expect(amount()).toBe("1000");
      expect(container.querySelector(".holdem-action-bet")?.textContent).toBe("레이즈 1000");
    }
  });

  it("keeps controls usable when storage access is blocked", () => {
    const storage = vi.spyOn(window, "localStorage", "get");
    onTestFinished(() => storage.mockRestore());
    storage.mockImplementation(() => {
      throw new Error("Blocked");
    });
    const { container, click } = mountTable();
    click(".holdem-speed-slow");
    click(".holdem-sound-toggle");
    expect(container.querySelector(".holdem-app")?.getAttribute("data-speed")).toBe("slow");
    expect(container.querySelector(".holdem-sound-toggle")?.textContent).toBe("Muted");
  });

  it("opens a two-seat table with two visible player cards", () => {
    const { container, events } = mountTable();

    expect(container.querySelector('.holdem-seat-count [aria-pressed="true"]')?.textContent).toBe(
      "2P",
    );
    expect(container.querySelectorAll(".holdem-seat")).toHaveLength(2);
    expect(
      container.querySelectorAll(".holdem-player .holdem-card:not(.holdem-card--back)"),
    ).toHaveLength(2);
    expect(events).toMatchObject([{ type: "match-started", seatCount: 2, handNumber: 1 }]);
  });

  it("P2P 기본 닉네임을 생성해도 솔로 첫 핸드와 새 매치의 카드 분배 난수열을 유지한다", () => {
    let calls = 0;
    const { container, click } = mountTable({ rng: () => (calls++ % 10) / 10 });

    // 52장 덱을 한 번 섞을 때마다 난수를 51개 사용합니다.
    expect(calls).toBe(51);
    expect(playerCardLabels(container)).toEqual(["A of spades", "9 of clubs"]);

    click(".holdem-new-match");

    expect(calls).toBe(102);
    expect(playerCardLabels(container)).toEqual(["2 of diamonds", "3 of clubs"]);
  });

  it("솔로 매치의 두 번째 핸드에서 스택과 카드를 유지하며 언어를 바꾼다", async () => {
    const { container, click, events, changeLocale } = mountLocalizedTable();
    click(".holdem-action-allin");
    await vi.advanceTimersByTimeAsync(botDelayMs);
    click(".holdem-next-hand");

    const stacks = () =>
      Array.from(container.querySelectorAll(".holdem-stack"), (node) => node.textContent);
    const initialStacks = stacks();
    const initialCards = playerCardLabels(container);
    expect(initialStacks).toHaveLength(2);
    expect(initialCards).toEqual([expect.any(String), expect.any(String)]);
    expect(container.querySelector(".holdem-hand")?.textContent).toBe("Hand #2");

    changeLocale("ko");

    expect(container.querySelector(".holdem-hand")?.textContent).toBe("핸드 #2");
    expect(stacks()).toEqual(initialStacks);
    expect(playerCardLabels(container)).toEqual(initialCards);
    expect(events.filter(({ type }) => type === "match-started")).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(botDelayMs);
    expect(events.at(-1)?.type).toBe("bot-acted");
  });

  it.each([
    {
      screen: "설정",
      setup() {
        const table = mountLocalizedTable();
        table.click(".holdem-mode-p2p");
        expect(table.container.querySelector(".holdem-create-room")).not.toBeNull();
        return table;
      },
    },
    {
      screen: "로비",
      async setup() {
        const hub = new MockP2pHub();
        const table = mountLocalizedTable({
          generateCode: () => hub.roomCode,
          connectTransport: () => Promise.resolve(hub.connect("host")),
        });
        table.click(".holdem-mode-p2p");
        table.click(".holdem-create-room");
        await vi.waitUntil(() => table.container.querySelector(".holdem-add-bot"));
        return table;
      },
    },
    {
      screen: "종료",
      async setup() {
        const hub = new MockP2pHub();
        const host = new HostMatchSession({
          transport: hub.connect("host"),
          hostName: "Host",
          onUpdate: () => {},
        });
        onTestFinished(() => host.close());
        const table = mountLocalizedTable({
          locationSearch: `?room=${hub.roomCode}`,
          connectTransport: () => Promise.resolve(hub.connect("guest")),
        });
        table.click('[data-testid="holdem-join-room"]');
        await vi.waitUntil(
          () =>
            table.container.querySelector('[data-testid="holdem-lobby-seats"]')?.children.length ===
            2,
        );
        hub.disconnect("host");
        expect(table.container.querySelector('[data-testid="holdem-p2p-ended"]')).not.toBeNull();
        return table;
      },
    },
  ])("P2P $screen 화면에서 테이블 언어를 한 번만 바꾼다", async (caseRow) => {
    const { container, changeLocale } = await caseRow.setup();
    const setP2pLocale = vi.spyOn(HoldemP2pController.prototype, "setLocale");
    onTestFinished(() => setP2pLocale.mockRestore());
    const setTableLocale = vi.spyOn(HoldemTableUi.prototype, "setLocale");
    onTestFinished(() => setTableLocale.mockRestore());

    changeLocale("ko");

    expect(setP2pLocale).toHaveBeenCalledExactlyOnceWith("ko");
    expect(setP2pLocale).toHaveReturnedWith(false);
    expect(setTableLocale).toHaveBeenCalledExactlyOnceWith("ko");
    expect(container.querySelector(".holdem-log-title")?.textContent).toBe("진행 기록");
  });

  it("P2P 경기 중 언어를 바꿔도 고정한 용어 설명과 포커스, 베팅 금액을 유지한다", async () => {
    const hub = new MockP2pHub();
    const { container, click, startHostMatch, changeLocale } = mountLocalizedTable({
      generateCode: () => hub.roomCode,
      connectTransport: () => Promise.resolve(hub.connect("host")),
      isTrackerInitiallyVisible: true,
    });
    document.body.append(container);
    onTestFinished(() => container.remove());
    click(".holdem-mode-p2p");
    await startHostMatch();
    click(".holdem-quick-max");
    const term = () => container.querySelector<HTMLButtonElement>(".holdem-tracker-unseen");
    const tooltip = container.querySelector<HTMLElement>('[role="tooltip"]');
    expect.assert(tooltip);
    term()?.focus();
    click(".holdem-tracker-unseen");
    expect(term()?.getAttribute("aria-expanded")).toBe("true");
    expect(tooltip.querySelector("strong")?.textContent).toBe("Unseen cards");

    const render = vi.spyOn(HoldemTableUi.prototype, "render");
    onTestFinished(() => render.mockRestore());
    changeLocale("ko");

    expect(term()?.getAttribute("aria-expanded")).toBe("true");
    expect(term()?.getAttribute("aria-describedby")).toBe(tooltip.id);
    expect(tooltip.hidden).toBe(false);
    expect(tooltip.querySelector("strong")?.textContent).toBe("미공개 카드");
    expect(document.activeElement).toBe(term());
    expect(container.querySelector<HTMLInputElement>(".holdem-slider")?.value).toBe("1000");
    expect(render).toHaveBeenCalledOnce();
  });

  it("P2P 퇴장 문구를 번역할 때 테이블 언어를 한 번만 바꾸고 슬라이더 입력을 유지한다", async () => {
    const hub = new MockP2pHub();
    const guest = hub.connect("guest");
    onTestFinished(() => guest.leave());
    const { container, click, startHostMatch, changeLocale } = mountLocalizedTable({
      generateCode: () => hub.roomCode,
      connectTransport: () => Promise.resolve(hub.connect("host")),
    });
    document.body.append(container);
    onTestFinished(() => container.remove());
    click(".holdem-mode-p2p");
    await startHostMatch();
    await guest.leave();

    const status = () => container.querySelector(".holdem-status")?.textContent;
    const slider = () => container.querySelector<HTMLInputElement>(".holdem-slider");
    expect(status()).toBe("Guest left the table.");
    click(".holdem-quick-max");
    slider()?.focus();
    const setTableLocale = vi.spyOn(HoldemTableUi.prototype, "setLocale");
    onTestFinished(() => setTableLocale.mockRestore());

    changeLocale("ko");

    expect(setTableLocale).toHaveBeenCalledExactlyOnceWith("ko", {
      waitingMessage: null,
      statusMessage: "Guest님이 테이블을 떠났습니다.",
    });
    expect(status()).toBe("Guest님이 테이블을 떠났습니다.");
    expect(slider()?.value).toBe("1000");
    expect(document.activeElement).toBe(slider());
  });

  it("방을 유지하며 변경된 주소로 초대 링크를 갱신한다", async () => {
    const hub = new MockP2pHub();
    let url = "https://example.com/en/holdem/";
    const { container, click, changeLocale } = mountLocalizedTable({
      generateCode: () => hub.roomCode,
      getLocationUrl: () => url,
      connectTransport: () => Promise.resolve(hub.connect("host")),
    });
    click(".holdem-mode-p2p");
    click(".holdem-create-room");
    const invite = () =>
      container.querySelector<HTMLInputElement>('[data-testid="holdem-invite-url"]')?.value;
    await vi.waitFor(() => expect(invite()).toBe("https://example.com/en/holdem/?room=PLAY23"));

    url = "https://example.com/ko/holdem/#table";
    changeLocale("ko");

    expect(invite()).toBe("https://example.com/ko/holdem/?room=PLAY23");
    expect(hub.departures).toEqual([]);
  });

  it("테이블 정리 시 한 번만 구독을 해제하고 이후 언어 변경 알림을 무시한다", () => {
    const setTableLocale = vi.spyOn(HoldemTableUi.prototype, "setLocale");
    onTestFinished(() => setTableLocale.mockRestore());
    const setRoomLocale = vi.spyOn(HoldemP2pController.prototype, "setLocale");
    onTestFinished(() => setRoomLocale.mockRestore());
    const { dispose, changeLocale, unsubscribe } = mountLocalizedTable();

    dispose();
    dispose();
    changeLocale("ko");

    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(setTableLocale).not.toHaveBeenCalled();
    expect(setRoomLocale).not.toHaveBeenCalled();
  });

  it("구독 해제가 실패해도 테이블을 정리하고 세션 종료 오류까지 모아 전달한다", () => {
    const container = document.createElement("div");
    const unsubscribeError = new Error("Failed to unsubscribe");
    const sessionError = new Error("Failed to report session closure");
    const dispose = mountHoldem(container, {
      subscribeLocale: () => () => {
        throw unsubscribeError;
      },
      onEvent(event) {
        if (event.type === "session-closed") {
          throw sessionError;
        }
      },
    });
    onTestFinished(dispose);

    expect(dispose).toThrow(expect.objectContaining({ errors: [unsubscribeError, sessionError] }));
    expect(container.childElementCount).toBe(0);
  });

  it("records solo events with the supplied clock before notifying the observer", () => {
    const diagnostics = new HoldemDiagnostics();
    const observed: HoldemEvent[] = [];
    const dispose = mountHoldem(document.createElement("div"), {
      diagnostics,
      now: () => 1234,
      onEvent: (event) => {
        expect(diagnostics.getRecent().at(-1)).toBe(event);
        observed.push(event);
      },
    });
    onTestFinished(dispose);

    dispose();

    expect(observed).toMatchObject([
      { type: "match-started", scope: "solo", timestamp: 1234 },
      { type: "session-closed", scope: "solo", timestamp: 1234 },
    ]);
    expect(diagnostics.getRecent()).toEqual(observed);
  });

  it("waits for the bot, settles the hand and deals the next hand on demand", async () => {
    const { container, events, click } = mountTable();

    click(".holdem-action-allin");
    await vi.advanceTimersByTimeAsync(botDelayMs - 1);
    expect(events.slice(1)).toMatchObject([{ type: "action-applied", actionType: "all-in" }]);
    expect(container.querySelector(".holdem-next-hand")).toBeNull();

    await vi.advanceTimersByTimeAsync(1);
    expect(events.slice(2)).toMatchObject([
      { type: "bot-acted", actionType: "fold" },
      { type: "hand-settled", handNumber: 1 },
    ]);

    click(".holdem-next-hand");
    expect(container.querySelector(".holdem-hand")?.textContent).toBe("Hand #2");
  });

  it.each(["solo", "host"] as const)("restarts the %s match from the result dock", async (mode) => {
    const { container, events, click } = await finishMatch(mode);

    click(".holdem-rematch");
    expect(events.at(-1)).toMatchObject({ scope: mode, type: "match-started", handNumber: 1 });
    expect(container.querySelector(".holdem-match-over")).toBeNull();
    expect(container.querySelector(".holdem-action-call")).not.toBeNull();
  });

  it("returns the host to the lobby from the result dock", async () => {
    const { container, click } = await finishMatch("host");

    click(".holdem-match-lobby");
    const seats = container.querySelector('.holdem-overlay [data-testid="holdem-lobby-seats"]');
    expect(seats?.children).toHaveLength(2);
  });

  it.each(["new-match", "seat-count-4"])("deals again on %s before the first action", (control) => {
    const sound = createSoundPlayer();
    const { container, click } = mountTable({ sound });
    const firstCard = container.querySelector(".holdem-player .holdem-card--dealt");
    expect(firstCard).not.toBeNull();
    expect(sound.playShuffle).not.toHaveBeenCalled();
    click(`.holdem-${control}`);
    expect(container.querySelector(".holdem-hand")?.textContent).toBe("Hand #1");
    expect(container.contains(firstCard)).toBe(false);
    expect(container.querySelectorAll(".holdem-player .holdem-card--dealt")).toHaveLength(2);
    expect(sound.playShuffle).toHaveBeenCalledOnce();
    expect(sound.playDeal).toHaveBeenCalledOnce();
  });

  it.each(["solo", "host"])("continues %s turns after playback throws", async (mode) => {
    const sound = createSoundPlayer();
    const fail = () => {
      throw new Error("Playback failed");
    };
    sound.playChips.mockImplementation(fail);
    sound.playFold.mockImplementation(fail);
    const hub = new MockP2pHub();
    const { container, click, events, startHostMatch } = mountTable({
      sound,
      generateCode: () => hub.roomCode,
      connectTransport: () => Promise.resolve(hub.connect("host")),
    });

    if (mode === "host") {
      click(".holdem-mode-p2p");
      await startHostMatch();
    }

    click(".holdem-action-allin");
    expect(sound.playChips).toHaveBeenCalledWith("all-in");
    expect(events.at(-1)).toMatchObject({ scope: mode, type: "action-applied" });
    await vi.advanceTimersByTimeAsync(botDelayMs);
    expect(sound.playFold).toHaveBeenCalledOnce();
    expect(events).toContainEqual(expect.objectContaining({ scope: mode, type: "bot-acted" }));
    expect(container.querySelector(".holdem-next-hand")).not.toBeNull();
  });

  it("switches to four seats and retains them on restart", () => {
    const { container, events, click } = mountTable();

    click(".holdem-seat-count-4");
    expect(container.querySelector('.holdem-seat-count [aria-pressed="true"]')?.textContent).toBe(
      "4P",
    );
    expect(container.querySelectorAll(".holdem-seat")).toHaveLength(4);
    expect(events.at(-1)).toMatchObject({ type: "match-started", seatCount: 4 });

    click(".holdem-new-match");
    expect(events).toHaveLength(3);
    expect(events.at(-1)).toMatchObject({ type: "match-started", seatCount: 4 });
  });

  it("closes once and cancels the pending bot turn", async () => {
    const disposeSession = vi.spyOn(SoloMatchSession.prototype, "dispose");
    onTestFinished(() => disposeSession.mockRestore());
    const { container, events, click, dispose } = mountTable();
    click(".holdem-action-call");
    expect(vi.getTimerCount()).toBe(1);

    dispose();
    dispose();

    expect(disposeSession).toHaveBeenCalledTimes(1);
    expect(container.childElementCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(botDelayMs);
    expect(events.map(({ type }) => type)).toEqual([
      "match-started",
      "action-applied",
      "session-closed",
    ]);
  });

  it("테이블 연결이 실패하면 원래 오류를 전달하고 주입한 사운드의 예약만 취소한다", () => {
    const container = document.createElement("div");
    const failure = new Error("Cannot attach table");
    const append = vi.spyOn(container, "append").mockImplementation((...nodes) => {
      container.replaceChildren(...nodes);
      throw failure;
    });
    onTestFinished(() => append.mockRestore());
    const sound = createSoundPlayer();
    const onEvent = vi.fn<(event: HoldemEvent) => void>();

    expect(() => mountHoldem(container, { sound, onEvent })).toThrow(failure);
    expect(container.childElementCount).toBe(0);
    expect(onEvent).not.toHaveBeenCalled();
    expect(sound.cancelPending).toHaveBeenCalledOnce();
    expect(sound.dispose).not.toHaveBeenCalled();
  });

  it("removes the table and propagates session initialization errors", () => {
    const container = document.createElement("div");
    const error = new Error("Cannot start match");
    const onEvent = () => {
      throw error;
    };

    expect(() => mountHoldem(container, { onEvent })).toThrow(error);
    expect(container.childElementCount).toBe(0);
  });

  it("pauses a pending solo bot and resumes with a full delay on return", async () => {
    const { container, events, click } = mountTable();
    click(".holdem-action-allin");
    await vi.advanceTimersByTimeAsync(botDelayMs - 1);
    click('[data-testid="holdem-mode-p2p"]');

    expect(container.querySelector(".holdem-seat-count")?.hasAttribute("hidden")).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(botDelayMs * 2);
    expect(events.map(({ type }) => type)).toEqual(["match-started", "action-applied"]);

    click('[data-testid="holdem-mode-solo"]');
    expect(container.querySelector(".holdem-seat-count")?.hasAttribute("hidden")).toBe(false);
    expect(container.querySelector(".holdem-overlay")?.childElementCount).toBe(0);
    await vi.advanceTimersByTimeAsync(botDelayMs - 1);
    expect(events).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(events.slice(2)).toMatchObject([
      { scope: "solo", type: "bot-acted", actionType: "fold" },
      { scope: "solo", type: "hand-settled" },
    ]);
    expect(container.querySelector(".holdem-next-hand")).not.toBeNull();
  });

  it("restores a solo showdown after a host game without replaying the board or result", async () => {
    const sound = createSoundPlayer();
    const hub = new MockP2pHub();
    const { container, click, events, startHostMatch } = mountTable({
      sound,
      initialSpeed: "fast",
      rng: () => 0.38,
      generateCode: () => hub.roomCode,
      connectTransport: () => Promise.resolve(hub.connect("host")),
    });
    click(".holdem-action-allin");
    await vi.advanceTimersByTimeAsync(botDelayMs);
    expect(events.at(-1)).toMatchObject({ type: "hand-settled", reason: "showdown" });
    expect(sound.playShowdown.mock.calls).toEqual([[false, 1330]]);
    expect(container.querySelectorAll(".holdem-card--reveal")).toHaveLength(2);
    expect(sound.playDeal).toHaveBeenCalledTimes(7);
    sound.cancelPending.mockClear();
    click(".holdem-mode-p2p");
    expect(sound.cancelPending).toHaveBeenCalled();
    expect(sound.playShowdown).toHaveBeenCalledOnce();
    expect(sound.playDeal).toHaveBeenCalledTimes(7);
    expect(sound.playShuffle).not.toHaveBeenCalled();
    await startHostMatch();
    expect(container.querySelector(".holdem-board .holdem-card")).toBeNull();
    sound.cancelPending.mockClear();
    sound.playShowdown.mockClear();
    sound.playShuffle.mockClear();
    sound.playDeal.mockClear();

    click(".holdem-mode-solo");
    expect(sound.cancelPending).toHaveBeenCalled();
    expect(sound.playShowdown).not.toHaveBeenCalled();
    expect(sound.playShuffle).not.toHaveBeenCalled();
    expect(sound.playDeal).not.toHaveBeenCalled();
    expect(container.querySelectorAll(".holdem-board .holdem-card")).toHaveLength(5);
    expect(
      container.querySelector(".holdem-card--dealt, .holdem-card--reveal, .holdem-street--changed"),
    ).toBeNull();
    const summary = container.querySelector<HTMLElement>(".holdem-match-summary");
    expect(summary?.style.getPropertyValue("--settle-delay")).toBe("");
    expect(summary?.className).not.toContain("holdem-status-settle");

    for (const selector of [
      ".holdem-status--settled",
      ".holdem-seat--winner",
      ".holdem-card--winner",
      ".holdem-winnings",
    ]) {
      expect(container.querySelector<HTMLElement>(selector)?.style.animationName).toBe("none");
    }
  });

  it("초대 링크에서 Escape를 누를 때마다 툴팁, 규칙, 방 설정을 차례로 닫는다", () => {
    const { href, state } = openInvitation();
    const { container, click } = mountTable();
    document.body.append(container);
    onTestFinished(() => container.remove());

    const setup = container.querySelector('[data-testid="holdem-p2p-lobby"]');
    const solo = container.querySelector('[data-testid="holdem-mode-solo"]');
    expect(
      setup?.querySelector<HTMLInputElement>('[data-testid="holdem-room-code-input"]')?.value,
    ).toBe("PLAY23");
    click('[data-testid="holdem-rules-toggle"]');
    const dialog = container.querySelector<HTMLElement>('[data-testid="holdem-rules-dialog"]');
    expect.assert(dialog);

    // 규칙을 열면 테이블 툴팁은 닫히므로 모달 안에 용어 버튼과 툴팁을 연결합니다.
    const term = document.createElement("button");
    term.dataset.term = "table:pot";
    dialog.append(term);
    const tooltip = new HoldemTermTooltip({
      root: dialog,
      resolve: () => getHoldemLabels("en").terms["table:pot"],
    });
    onTestFinished(() => tooltip.dispose());
    term.focus();
    expect(document.activeElement).toBe(term);
    expect(tooltip.isOpen()).toBe(true);

    function pressEscape() {
      const target = document.activeElement;
      expect.assert(target && container.contains(target));
      target.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      );
    }

    const onTarget = vi.fn<(event: KeyboardEvent) => void>();
    term.addEventListener("keydown", onTarget);
    pressEscape();

    expect(onTarget).not.toHaveBeenCalled();
    expect(tooltip.isOpen()).toBe(false);
    expect(dialog.isConnected).toBe(true);
    expect(container.querySelector('[data-testid="holdem-p2p-lobby"]')).toBe(setup);
    expect(window.location.href).toBe(href);

    pressEscape();

    expect(container.querySelector('[data-testid="holdem-rules-dialog"]')).toBeNull();
    expect(container.querySelector('[data-testid="holdem-p2p-lobby"]')).toBe(setup);
    expect(window.location.href).toBe(href);

    pressEscape();

    expect(container.querySelector('[data-testid="holdem-p2p-lobby"]')).toBeNull();
    expect(solo?.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(solo);
    expect(window.location.pathname).toBe("/games/holdem/");
    expect(window.location.search).toBe("?source=qr");
    expect(window.location.hash).toBe("#table");
    expect(window.history.state).toEqual(state);
  });

  it("removes only the room query when returning to solo from a browser invitation", () => {
    const { state } = openInvitation("?room=PLAY23&src=x%20y&blank&x=~");
    const { container, click } = mountTable();
    const code = container.querySelector<HTMLInputElement>(
      '[data-testid="holdem-room-code-input"]',
    );
    expect(code?.value).toBe("PLAY23");

    click(".holdem-mode-solo");

    expect(window.location.pathname).toBe("/games/holdem/");
    expect(window.location.search).toBe("?src=x%20y&blank&x=~");
    expect(window.location.hash).toBe("#table");
    expect(window.history.state).toEqual(state);
  });

  it("removes encoded room keys and preserves malformed and unrelated keys", () => {
    openInvitation("?r%6Fom=play23&%ZZ=1&ro+om=2&room=PLAY23");
    const { click } = mountTable();

    click(".holdem-mode-solo");

    expect(window.location.search).toBe("?%ZZ=1&ro+om=2");
  });

  it("preserves a replacement invitation and never retries cleanup on later returns", () => {
    const { href, state } = openInvitation();
    const { click } = mountTable();
    window.history.replaceState(state, "", "?room=NEXT42&arg=4#t");
    const nextHref = window.location.href;

    click(".holdem-mode-solo");
    expect(window.location.href).toBe(nextHref);

    click(".holdem-mode-p2p");
    window.history.replaceState(state, "", href);
    click(".holdem-mode-solo");
    expect(window.location.href).toBe(href);
  });

  it("reads locationSearch once and uses the first invitation", () => {
    const container = document.createElement("div");
    let reads = 0;
    const dispose = mountHoldem(container, {
      get locationSearch() {
        reads += 1;
        return reads === 1 ? "?room=PLAY23" : "?room=NEXT42";
      },
    });
    onTestFinished(dispose);

    expect(reads).toBe(1);
    expect(
      container.querySelector<HTMLInputElement>('[data-testid="holdem-room-code-input"]')?.value,
    ).toBe("PLAY23");
  });

  it("resumes solo play even when replacing the invitation URL fails", () => {
    openInvitation();
    const { click, events } = mountTable();
    const replaceState = vi.spyOn(window.history, "replaceState");
    onTestFinished(() => replaceState.mockRestore());
    replaceState.mockImplementation(() => {
      throw new Error("Cannot replace history state");
    });

    expect(() => click(".holdem-mode-solo")).not.toThrow();
    expect(replaceState).toHaveBeenCalled();
    click(".holdem-action-call");
    expect(events.at(-1)).toMatchObject({ scope: "solo", type: "action-applied" });
  });

  it("keeps the browser invitation when disposing without returning to solo", () => {
    const { href } = openInvitation();
    const { dispose } = mountTable();

    dispose();

    expect(window.location.href).toBe(href);
  });

  it("keeps the browser invitation when locationSearch is supplied", () => {
    const { href } = openInvitation();
    const { click } = mountTable({ locationSearch: "?room=PLAY23" });

    click(".holdem-mode-solo");

    expect(window.location.href).toBe(href);
  });

  it("opens multiplayer setup with the invitation code and no pending bots", () => {
    // 4인 테이블에서는 봇이 먼저 행동하므로 대기실에서 봇 차례가 예약되는지 확인할 수 있습니다.
    const { container, click, changeLocale } = mountLocalizedTable({
      locale: "ko",
      generateNickname: () => generateNickname(() => 0),
      locationSearch: "?room=PLAY23",
      initialSeatCount: 4,
    });
    const mode = container.querySelector('[data-testid="holdem-mode-p2p"]');
    const code = container.querySelector<HTMLInputElement>(
      '[data-testid="holdem-room-code-input"]',
    );

    expect(mode?.getAttribute("aria-pressed")).toBe("true");
    expect(code?.value).toBe("PLAY23");
    expect(code?.disabled).toBe(false);
    expect(container.querySelector(".holdem-new-match")?.hasAttribute("hidden")).toBe(true);
    expect(vi.getTimerCount()).toBe(0);

    const nickname = container.querySelector<HTMLInputElement>(
      '[data-testid="holdem-p2p-nickname"]',
    );
    expect(nickname?.value).toBe("훌륭한사자100");
    changeLocale("en");
    expect(nickname?.value).toBe("GreatLion100");
    expect(code?.value).toBe("PLAY23");

    click('[data-testid="holdem-mode-solo"]');
    expect(vi.getTimerCount()).toBe(1);
  });

  it("applies a speed change to the host without rendering the paused solo table", async () => {
    isolatePreferences();
    const hub = new MockP2pHub();
    const { container, events, click, startHostMatch } = mountTable({
      initialSpeed: "slow",
      botDelayMs: undefined,
      rng: () => 0.5,
      generateNickname: () => generateNickname(() => 0.5),
      generateCode: () => hub.roomCode,
      connectTransport: () => Promise.resolve(hub.connect("host")),
    });
    click(".holdem-mode-p2p");
    await startHostMatch();
    click(".holdem-action-allin");
    await vi.advanceTimersByTimeAsync(1400);
    expect(events.at(-1)?.type).toBe("action-applied");
    click(".holdem-speed-fast");
    expect(container.querySelector(".holdem-new-match")?.hasAttribute("hidden")).toBe(true);
    expect(container.querySelector(".holdem-player .holdem-name")?.textContent).toBe(
      "ConfidentWhale550",
    );
    await vi.advanceTimersByTimeAsync(560);
    expect(events[3]).toMatchObject({ scope: "host", type: "bot-acted" });
  });

  it("shares diagnostics across modes and sends table actions to the host", async () => {
    const diagnostics = new HoldemDiagnostics();
    const hub = new MockP2pHub();
    const copyText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    const { container, events, click, dispose } = mountTable({
      diagnostics,
      now: () => 1234,
      generateCode: () => hub.roomCode,
      getLocationUrl: () => "https://example.com/holdem",
      connectTransport: () => Promise.resolve(hub.connect("host")),
      copyText,
    });

    click(".holdem-mode-p2p");
    click(".holdem-create-room");
    await vi.waitFor(() => expect(container.querySelector(".holdem-lobby-copy")).not.toBeNull());
    click(".holdem-lobby-copy");
    expect(copyText).toHaveBeenCalledWith("https://example.com/holdem?room=PLAY23");
    click(".holdem-add-bot");
    click(".holdem-start-match");
    click(".holdem-action-call");

    expect(events).toMatchObject([
      { scope: "solo", type: "match-started", timestamp: 1234 },
      { scope: "host", type: "match-started", timestamp: 1234 },
      { scope: "host", type: "action-applied", actionType: "call", timestamp: 1234 },
    ]);
    expect(diagnostics.getRecent()).toEqual(events);

    dispose();
    await vi.waitFor(() => expect(hub.departures).toEqual(["host"]));
  });

  it.each([
    { eventType: "match-started", isP2pCleanupErrorInjected: false },
    { eventType: "session-closed", isP2pCleanupErrorInjected: false },
    { eventType: "session-closed", isP2pCleanupErrorInjected: true },
  ])(
    "preserves errors when $eventType and UI cleanup fail (P2P failure: $isP2pCleanupErrorInjected)",
    ({ eventType, isP2pCleanupErrorInjected }) => {
      const container = document.createElement("div");
      const p2pError = new Error("Failed to dispose room");
      const sessionError = new Error(`Failed to report ${eventType}`);
      const uiError = new Error("Failed to dispose table");

      if (isP2pCleanupErrorInjected) {
        const cleanupRoom = vi.spyOn(HoldemP2pController.prototype, "dispose");
        onTestFinished(() => cleanupRoom.mockRestore());
        cleanupRoom.mockImplementationOnce(function (this: HoldemP2pController) {
          cleanupRoom.mockRestore();
          this.dispose();
          throw p2pError;
        });
      }

      const cleanup = vi.spyOn(HoldemTableUi.prototype, "dispose");
      onTestFinished(() => cleanup.mockRestore());
      cleanup.mockImplementationOnce(function (this: HoldemTableUi) {
        cleanup.mockRestore();
        this.dispose();
        throw uiError;
      });

      let failure: AggregateError | undefined;
      try {
        const dispose = mountHoldem(container, {
          onEvent: (event) => {
            if (event.type === eventType) {
              throw sessionError;
            }
          },
        });
        onTestFinished(dispose);
        dispose();
      } catch (error) {
        if (error instanceof AggregateError === false) {
          throw error;
        }

        failure = error;
      }

      expect(container.childElementCount).toBe(0);
      expect(failure?.message).toBe("Failed to dispose Hold'em resources.");
      const expected = isP2pCleanupErrorInjected
        ? [p2pError, sessionError, uiError]
        : [sessionError, uiError];
      expect(failure?.errors).toHaveLength(expected.length);

      for (const [index, error] of expected.entries()) {
        expect(failure?.errors[index]).toBe(error);
      }
    },
  );
});
