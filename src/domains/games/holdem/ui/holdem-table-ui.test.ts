// Astro 타입 생성 전에도 UI를 단독으로 검사하려면 CSS 모듈 선언이 필요합니다.
/// <reference types="astro/client" />
// @vitest-environment happy-dom
// cspell:words allin describedby haspopup preflop
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { HoldemSoundEngine, type HoldemSoundPlayer } from "../audio/holdem-sound-engine.ts";
import type { HoldemSpeed } from "../constants/pacing.ts";
import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { getLegalActions } from "../engine/get-legal-actions.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import { startNextHand } from "../engine/start-next-hand.ts";
import { createSoundPlayer } from "../testing/create-sound-player.ts";
import type { LegalActions, PlayerAction, PublicSeatView, SeatTableView } from "../types/game.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";
import { HoldemTableUi, type HoldemTableUiCallbacks } from "./holdem-table-ui.ts";
import { HoldemTermTooltip } from "./holdem-term-tooltip.ts";

const viewer: PublicSeatView = {
  id: "A",
  name: "Alice",
  kind: "human",
  stack: 940,
  holeCards: [
    { rank: 14, suit: "hearts" },
    { rank: 13, suit: "spades" },
  ],
  holeCardCount: 2,
  streetBet: 0,
  totalBet: 60,
  hasFolded: false,
  isAllIn: false,
  isSittingOut: false,
};
const opponent: PublicSeatView = { ...viewer, id: "B", name: "Bob", holeCards: null };

const opening: SeatTableView = {
  viewerSeatId: "A",
  config: { startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  handNumber: 1,
  buttonIndex: 0,
  smallBlindSeatId: "A",
  bigBlindSeatId: "B",
  street: "flop",
  communityCards: [
    { rank: 2, suit: "diamonds" },
    { rank: 5, suit: "spades" },
    { rank: 9, suit: "hearts" },
  ],
  pot: 120,
  sidePots: [{ amount: 120, eligibleSeatIds: ["A", "B"] }],
  currentBet: 0,
  minRaiseIncrement: 20,
  actingSeatId: "A",
  seats: [viewer, opponent],
  log: [
    { street: "flop", actorId: "B", actorName: "Bob", action: { type: "check" }, chipsDelta: 0 },
  ],
  result: null,
  matchWinnerId: null,
};

const facingBet: SeatTableView = {
  ...opening,
  pot: 160,
  currentBet: 40,
  minRaiseIncrement: 40,
  seats: [viewer, { ...opponent, stack: 900, streetBet: 40, totalBet: 100 }],
  log: [
    {
      street: "flop",
      actorId: "B",
      actorName: "Bob",
      action: { type: "bet", amount: 40 },
      chipsDelta: 40,
    },
  ],
};

const paired: SeatTableView = {
  ...opening,
  communityCards: [
    { rank: 14, suit: "clubs" },
    { rank: 5, suit: "spades" },
    { rank: 9, suit: "hearts" },
  ],
};

const finished: SeatTableView = {
  ...facingBet,
  actingSeatId: null,
  pot: 0,
  seats: [
    { ...viewer, hasFolded: true },
    { ...opponent, stack: 1060 },
  ],
  result: {
    reason: "fold",
    potAwarded: 160,
    payouts: { B: 160 },
    potBreakdown: [{ potIndex: 0, amount: 160, winners: ["B"], shares: { B: 160 } }],
    winners: ["B"],
    showdowns: [],
  },
};

const raising: LegalActions = {
  canFold: true,
  canCheck: false,
  callAmount: 40,
  canBet: false,
  canRaise: true,
  minBetTo: 80,
  maxBetTo: 940,
  canAllIn: true,
};
const betting: LegalActions = {
  ...raising,
  canFold: false,
  canCheck: true,
  callAmount: 0,
  canBet: true,
  canRaise: false,
  minBetTo: 20,
};

/** 포커스를 확인할 수 있도록 테스트마다 독립된 테이블을 문서에 연결합니다. */
function mountTable(
  sound?: HoldemSoundPlayer,
  matchCallbacks: Pick<HoldemTableUiCallbacks, "onRematch" | "onReturnToLobby"> = {},
  locale = "en",
) {
  const container = document.createElement("div");
  document.body.append(container);
  onTestFinished(() => container.remove());

  const onAction = vi.fn<(action: PlayerAction) => void>();
  const onNextHand = vi.fn<() => void>();
  const onNewMatch = vi.fn<() => void>();
  const onSeatCountChange = vi.fn<(count: 2 | 4 | 6) => void>();
  const onSpeedChange = vi.fn<(speed: HoldemSpeed) => void>();
  const onMuteChange = vi.fn<(isMuted: boolean) => void>();
  const onHintChange = vi.fn<(isHintEnabled: boolean) => void>();
  const onTrackerChange = vi.fn<(isTrackerVisible: boolean) => void>();
  const ui = new HoldemTableUi(container, {
    locale,
    initialSeatCount: 4,
    sound,
    callbacks: {
      ...matchCallbacks,
      onAction,
      onNextHand,
      onNewMatch,
      onSeatCountChange,
      onSpeedChange,
      onMuteChange,
      onHintChange,
      onTrackerChange,
    },
  });
  onTestFinished(() => ui.dispose());

  function button(name: string) {
    const control = container.querySelector(`button[data-testid="holdem-${name}"]`);

    if (control instanceof HTMLButtonElement) {
      return control;
    }

    throw new Error(`Missing button: ${name}`);
  }

  return {
    ui,
    container,
    button,
    onAction,
    onNextHand,
    onNewMatch,
    onSeatCountChange,
    onSpeedChange,
    onMuteChange,
    onHintChange,
    onTrackerChange,
  };
}

/** 비네트가 정산 시각을 계산할 때 쓰는 시계를 테이블 생성 전에 교체합니다. */
function mountTableWithFakeTimers() {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });

  return mountTable();
}

function press(key: string, modifiers: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", {
    ...modifiers,
    key,
    bubbles: true,
    cancelable: true,
  });
  window.dispatchEvent(event);

  return event.defaultPrevented;
}

/** 두 명이 올인한 핸드에서 각 행동 직후 플레이어에게 보이는 테이블을 준비합니다. */
function createAllInViews(viewerId: string) {
  const match = createMatch([viewer, opponent], undefined, () => 0.5);
  const shoved = applyAction(match, { type: "all-in" });

  return {
    initial: projectTableView(match, viewerId),
    shoved: projectTableView(shoved, viewerId),
    showdown: projectTableView(applyAction(shoved, { type: "call" }), viewerId),
  };
}

/** 상대의 두 카드만 순서대로 뒤집히는지 확인합니다. */
function expectOpponentFlips(container: HTMLElement, secondDelay: string, duration: string) {
  const flips = container.querySelectorAll<HTMLElement>(".holdem-opponents .holdem-card--reveal");
  expect(Array.from(flips, (card) => card.style.getPropertyValue("--reveal-delay"))).toEqual([
    "0ms",
    secondDelay,
  ]);

  for (const card of flips) {
    expect(card.style.getPropertyValue("--reveal-duration")).toBe(duration);
  }

  expect(container.querySelector(".holdem-player .holdem-card--reveal")).toBeNull();
}

/** 화면 외곽 비네트를 찾습니다. */
function getVignette(container: HTMLElement) {
  const vignette = container.querySelector<HTMLElement>(".holdem-vignette");
  expect.assert(vignette);

  return vignette;
}

/** 비네트의 상태와 불투명도, 연출, 정산 지연이 모두 초기화됐는지 확인합니다. */
function expectNoVignette(vignette: HTMLElement) {
  expect(vignette.dataset.vignette).toBeUndefined();
  expect(vignette.classList).toContain("opacity-0");
  expect(vignette.className).not.toContain("animate-[");
  expect(vignette.style.background).toBe("");
  expect(vignette.style.transition).toBe("");
  expect(vignette.style.getPropertyValue("--settle-delay")).toBe("");
}

/** 승리 비네트가 지연이나 애니메이션 없이 표시되는지 확인합니다. */
function expectStaticWinVignette(vignette: HTMLElement) {
  expect(vignette.dataset.vignette).toBe("win");
  expect(vignette.classList).toContain("opacity-35");
  expect(vignette.className).not.toContain("animate-[");
  expect(vignette.style.transition).toBe("");
  expect(vignette.style.getPropertyValue("--settle-delay")).toBe("");
}

/** 상태 표시와 승자 좌석, 승리 카드, 하단 결과 요약의 정산 시점이 같은지 확인합니다. */
function expectSettlementDelay(container: HTMLElement, delay: string) {
  for (const selector of [
    ".holdem-status--settled",
    ".holdem-seat--winner",
    ".holdem-hole .holdem-card--winner",
    ".holdem-board .holdem-card--winner",
    ".holdem-hand-summary, .holdem-match-summary",
  ]) {
    const elements = container.querySelectorAll<HTMLElement>(selector);
    expect(elements.length).toBeGreaterThan(0);

    for (const element of elements) {
      expect(element.style.getPropertyValue("--settle-delay")).toBe(delay);
    }
  }

  const summary = container.querySelector(".holdem-hand-summary, .holdem-match-summary");
  expect(
    summary?.classList.contains(
      "motion-safe:animate-[holdem-status-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    ),
  ).toBe(delay !== "");
}

describe("HoldemTableUi", () => {
  it("언어가 바뀌어도 툴바 설정과 현재 스트리트를 유지하고 접근성 이름까지 갱신한다", () => {
    const { ui, container, button } = mountTable(undefined, {}, "ko");
    ui.setMuted(true);
    ui.setSpeed("fast");
    ui.setHintEnabled(false);
    ui.render(facingBet, raising);

    for (const locale of ["en", "ko"]) {
      ui.setLocale(locale);
      const labels = getHoldemLabels(locale);
      expect(container.querySelector(".holdem-seat-count")?.getAttribute("aria-label")).toBe(
        labels.seatCount,
      );
      for (const count of [2, 4, 6] as const) {
        expect(button(`seat-count-${count}`).textContent).toBe(labels.seats[count]);
      }
      expect(button("new-match").textContent).toBe(labels.newMatch);
      expect(container.querySelector(".holdem-speed")?.getAttribute("aria-label")).toBe(
        labels.speed,
      );
      for (const speed of ["slow", "normal", "fast"] as const) {
        expect(button(`speed-${speed}`).textContent).toBe(labels.speeds[speed]);
      }
      expect(button("speed-fast").getAttribute("aria-pressed")).toBe("true");
      expect(button("sound-toggle").textContent).toBe(labels.soundOff);
      expect(button("sound-toggle").getAttribute("aria-pressed")).toBe("false");
      expect(button("rules-toggle").textContent).toBe(labels.rules.toggle);
      expect(button("hint-toggle").textContent).toBe(labels.hint.hintToggle);
      expect(button("hint-toggle").getAttribute("aria-pressed")).toBe("false");
      expect(button("tracker-toggle").textContent).toBe(labels.hint.trackerToggle);
      expect(button("tracker-toggle").getAttribute("aria-pressed")).toBe("true");
      expect(container.querySelector(".holdem-tracker-title")?.textContent).toBe(
        labels.hint.trackerTitle,
      );
      expect(container.querySelector(".holdem-streets")?.getAttribute("aria-label")).toBe(
        labels.streetProgress,
      );
      const steps = container.querySelectorAll(".holdem-streets button");
      expect(Array.from(steps, (step) => step.textContent)).toEqual(Object.values(labels.streets));
      expect(Array.from(steps, (step) => step.getAttribute("aria-label"))).toEqual(
        Object.values(labels.streets),
      );
      expect(button("street").textContent).toBe(labels.streets.flop);
    }
  });

  it("핸드와 입력 중인 레이즈 금액을 유지하며 전환 연출 없이 언어를 바꾼다", () => {
    const sound = createSoundPlayer();
    const { ui, container, button, onAction } = mountTable(sound, {}, "ko");
    ui.setMuted(true);
    ui.setSpeed("fast");
    ui.render({ ...facingBet, handNumber: 7 }, raising, { isNewHandForced: true });
    const slider = container.querySelector("input");
    expect.assert(slider);
    slider.value = "240";
    slider.dispatchEvent(new Event("input"));
    slider.focus();
    sound.setMuted.mockClear();
    const cards = () =>
      Array.from(
        container.querySelectorAll(".holdem-board .holdem-card, .holdem-player .holdem-card"),
        (card) => card.getAttribute("aria-label"),
      );
    const initialCards = cards();
    expect(initialCards).toHaveLength(5);

    const render = vi.spyOn(ui, "render");
    onTestFinished(() => render.mockRestore());
    for (const locale of ["en", "ko"]) {
      render.mockClear();
      ui.setLocale(locale);
      expect(render).toHaveBeenCalledOnce();
      const labels = getHoldemLabels(locale);
      const app = container.querySelector<HTMLElement>(".holdem-app");
      expect(app?.lang).toBe(locale);
      expect(app?.dataset.speed).toBe("fast");
      expect(container.querySelector(".holdem-hand")?.textContent).toBe(`${labels.hand} #7`);
      expect(cards()).toEqual(initialCards);
      expect(
        Array.from(container.querySelectorAll(".holdem-stack"), (node) => node.textContent),
      ).toEqual(["900", "940"]);
      expect(container.querySelector(".holdem-status")?.textContent).toBe(labels.yourTurn);
      expect(container.querySelector(".holdem-log-title")?.textContent).toBe(labels.log);
      expect(container.querySelector(".holdem-history .holdem-decision")?.textContent).toBe(
        `${labels.actions.bet} 40`,
      );
      expect(container.querySelector(".holdem-shortcuts")?.textContent).toBe(labels.shortcuts);
      expect(button("action-fold").textContent).toBe(labels.actions.fold);
      expect(button("action-call").textContent).toBe(`${labels.actions.call} 40`);
      expect(button("action-bet").textContent).toBe(`${labels.raiseTo} 240`);
      expect(button("action-allin").textContent).toBe(labels.actions["all-in"]);
      const current = container.querySelector("input");
      expect(current?.value).toBe("240");
      expect(current?.getAttribute("aria-label")).toBe(labels.raiseTo);
      expect(document.activeElement).toBe(current);
      expect(container.querySelector(".holdem-card--dealt, .holdem-entry--latest")).toBeNull();
    }

    expect(sound.isMuted()).toBe(true);
    expect(sound.setMuted).not.toHaveBeenCalled();
    expect(sound.playShuffle).not.toHaveBeenCalled();
    expect(sound.playDeal).not.toHaveBeenCalled();
    expect(sound.playCheck).not.toHaveBeenCalled();
    expect(sound.playFold).not.toHaveBeenCalled();
    expect(sound.playChips).not.toHaveBeenCalled();
    expect(sound.playTurnCue).not.toHaveBeenCalled();
    expect(sound.playShowdown).not.toHaveBeenCalled();
    expect(sound.playUiClick).not.toHaveBeenCalled();
    expect(onAction).not.toHaveBeenCalled();
    container.querySelector("input")?.blur();
    expect(press("r")).toBe(true);
    expect(onAction.mock.calls).toEqual([[{ type: "raise", amount: 240 }]]);
  });

  it("언어 전환으로 버튼 순서가 달라져도 콜 버튼에 포커스를 복원한다", () => {
    const { ui, button } = mountTable();
    ui.render(facingBet, raising);
    const call = button("action-call");
    button("action-fold").before(call);
    call.focus();

    ui.setLocale("ko");

    expect(button("action-call")).not.toBe(call);
    expect(document.activeElement).toBe(button("action-call"));
  });

  it("퇴장 문구를 번역하거나 지워도 레이즈 금액과 슬라이더 포커스를 유지한다", () => {
    const { ui, container } = mountTable(undefined, {}, "ko");
    ui.render(facingBet, raising, { statusMessage: "Bob님이 테이블을 떠났습니다." });
    const status = () => container.querySelector(".holdem-status")?.textContent;
    const slider = container.querySelector("input");
    expect.assert(slider);
    slider.value = "240";
    slider.dispatchEvent(new Event("input"));
    slider.focus();

    ui.setLocale("en", { statusMessage: "Bob left the table." });

    expect(status()).toBe("Bob left the table.");
    const translated = container.querySelector("input");
    expect(translated?.value).toBe("240");
    expect(document.activeElement).toBe(translated);

    ui.setLocale("en", { waitingMessage: null });
    expect(status()).toBe("Bob left the table.");

    ui.setLocale("en", { statusMessage: null });
    expect(status()).toBe("Your turn");
    expect(container.querySelector("input")?.value).toBe("240");
    expect(document.activeElement).toBe(container.querySelector("input"));
  });

  it("언어 전환 시 문구와 함께 전달한 추가 속성으로 새 매치와 재경기를 허용하지 않는다", () => {
    const { ui, container, button } = mountTable();
    ui.render({ ...finished, matchWinnerId: "B" }, raising, {
      isSoloControlsVisible: false,
      canStartNewMatch: false,
    });
    const overrides = {
      waitingMessage: "호스트 응답 대기 중",
      statusMessage: "Bob님이 테이블을 떠났습니다.",
      isSoloControlsVisible: true,
      canStartNewMatch: true,
    };

    ui.setLocale("ko", overrides);

    expect(container.querySelector(".holdem-status")?.textContent).toBe(overrides.statusMessage);
    expect(container.querySelector(".holdem-dock-status")?.textContent).toBe(
      overrides.waitingMessage,
    );
    expect(button("new-match").hidden).toBe(true);
    expect(button("new-match").disabled).toBe(true);
    expect(container.querySelector(".holdem-rematch")).toBeNull();
  });

  it("같은 언어에서 상태 문구의 getter를 한 번만 읽고 첫 값을 표시한다", () => {
    const { ui, container } = mountTable();
    ui.render(facingBet, raising);
    let reads = 0;

    ui.setLocale("en", {
      get statusMessage() {
        return ++reads === 1 ? "Bob left the table." : "Alice left the table.";
      },
    });

    expect(reads).toBe(1);
    expect(container.querySelector(".holdem-status")?.textContent).toBe("Bob left the table.");
  });

  it("열거할 수 없는 자체 속성으로 null을 전달해도 퇴장 문구를 지운다", () => {
    const { ui, container } = mountTable();
    ui.render(facingBet, raising, { statusMessage: "Bob left the table." });
    const overrides = { statusMessage: null };
    Object.defineProperty(overrides, "statusMessage", { enumerable: false });
    const status = () => container.querySelector(".holdem-status")?.textContent;
    expect(status()).toBe("Bob left the table.");

    ui.setLocale("en", overrides);

    expect(status()).toBe("Your turn");
  });

  it("열린 규칙 가이드의 족보 탭과 포커스를 유지하며 내용을 번역한다", () => {
    const { ui, container, button } = mountTable(undefined, {}, "ko");
    ui.render(opening, betting);
    button("rules-toggle").click();
    button("rules-tab-hands").click();
    button("rules-tab-hands").focus();

    for (const locale of ["en", "ko"]) {
      ui.setLocale(locale);
      const labels = getHoldemLabels(locale);
      expect(button("rules-toggle").getAttribute("aria-expanded")).toBe("true");
      expect(container.querySelector('[role="dialog"] h2')?.textContent).toBe(labels.rules.title);
      expect(button("rules-tab-hands").getAttribute("aria-selected")).toBe("true");
      expect(button("rules-tab-hands").textContent).toBe(labels.rules.tabs.hands);
      expect(document.activeElement).toBe(button("rules-tab-hands"));
      expect(container.querySelector('[role="tabpanel"]')?.textContent).toContain(
        labels.categories["royal-flush"],
      );
    }

    expect(press("Escape")).toBe(true);
    expect(document.activeElement).toBe(button("rules-toggle"));
  });

  it.each([
    [".holdem-pot", "table:pot"],
    [".holdem-tracker-hand", "category:high-card"],
  ] as const)("언어를 바꿔도 %s에 고정한 용어 설명을 유지한다", (selector, key) => {
    const { ui, container } = mountTable(undefined, {}, "ko");
    ui.render(opening, betting);
    const tooltip = container.querySelector<HTMLElement>('[role="tooltip"]');
    const trigger = container.querySelector<HTMLButtonElement>(selector);
    expect.assert(tooltip);
    expect.assert(trigger);
    trigger.focus();
    trigger.click();

    for (const locale of ["en", "ko"]) {
      ui.setLocale(locale);
      const current = container.querySelector(selector);
      expect(document.activeElement).toBe(current);
      expect(current?.getAttribute("aria-expanded")).toBe("true");
      expect(current?.getAttribute("aria-describedby")).toBe(tooltip.id);
      expect(tooltip.hidden).toBe(false);
      expect(tooltip.querySelector("p")?.textContent).toBe(
        getHoldemLabels(locale).terms[key].summary,
      );
    }
  });

  it("언어 전환으로 교체한 체크 버튼에 호버 설명과 단축키를 연결한다", () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { ui, container, button, onAction } = mountTable();
    ui.render(opening, betting);
    const tooltip = container.querySelector<HTMLElement>('[role="tooltip"]');
    expect.assert(tooltip);
    const check = button("action-check");
    check.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
    vi.advanceTimersByTime(260);
    expect(tooltip.hidden).toBe(false);

    ui.setLocale("ko");
    expect(button("action-check").textContent).toBe("체크");
    expect(check.hasAttribute("aria-describedby")).toBe(false);
    expect(button("action-check").getAttribute("aria-describedby")).toBe(tooltip.id);
    expect(tooltip.hidden).toBe(false);
    expect(tooltip.querySelector("p")?.textContent).toBe(
      getHoldemLabels("ko").terms["action:check"].summary,
    );
    check.click();
    expect(onAction).not.toHaveBeenCalled();
    expect(press("c")).toBe(true);
    expect(onAction.mock.calls).toEqual([[{ type: "check" }]]);
    expect(tooltip.hidden).toBe(true);
  });

  it("첫 렌더 전에도 언어를 적용하고 같은 언어나 해제 후 요청은 무시한다", () => {
    const sound = createSoundPlayer();
    const { ui, button } = mountTable(sound);
    ui.setLocale("ko");
    expect(button("sound-toggle").textContent).toBe("소리 켬");
    ui.setTrackerVisible(false);
    ui.render(opening, betting);
    ui.setLocale("en");
    expect(button("tracker-toggle").getAttribute("aria-pressed")).toBe("false");
    const check = button("action-check");
    expect(check.textContent).toBe("Check");
    const restart = button("new-match");
    sound.cancelPending.mockClear();
    ui.setLocale("fr");
    expect(button("action-check")).toBe(check);
    expect(sound.cancelPending).not.toHaveBeenCalled();
    ui.dispose();
    ui.setLocale("ko");
    expect(restart.textContent).toBe("New Match");
  });

  it("keeps seat count and speed buttons concentric with their tracks", () => {
    const { container } = mountTable();

    for (const selector of [".holdem-seat-count", ".holdem-speed"]) {
      const track = container.querySelector(selector);
      expect.assert(track);
      expect(track.classList).toContain("rounded-lg");
      expect(track.classList).toContain("p-1");
      expect(track.classList).not.toContain("border");

      const choices = track.querySelectorAll("button");
      expect(choices).toHaveLength(3);
      for (const choice of choices) {
        expect(choice.classList).toContain("rounded-sm");
      }
    }
  });

  it("pulses only the current step through all five streets of a settled hand", () => {
    const { ui, container, button } = mountTable();
    const labels = getHoldemLabels("en");
    let match = createMatch([viewer, opponent], undefined, () => 0);
    ui.render(projectTableView(match, "A"), getLegalActions(match, "A"));

    const group = container.querySelector('.holdem-streets[role="group"]');
    expect.assert(group);
    expect(group.getAttribute("aria-label")).toBe(labels.streetProgress);
    expect(group.classList).toContain("rounded-lg");
    expect(group.classList).toContain("border");
    expect(group.classList).toContain("p-[calc(0.25rem-1px)]");
    const steps = group.querySelectorAll<HTMLButtonElement>('button[type="button"]');
    expect(Array.from(steps, (step) => step.dataset.term)).toEqual([
      "street:preflop",
      "street:flop",
      "street:turn",
      "street:river",
      "street:showdown",
    ]);

    const expectCurrent = (street: SeatTableView["street"]) => {
      const active = button("street");
      expect(container.querySelector(".holdem-streets")).toBe(group);
      expect(active.textContent).toBe(labels.streets[street]);
      expect(active.dataset.term).toBe(`street:${street}`);
      expect(active.classList).toContain("bg-ink");
      expect(active.classList).toContain("text-canvas");
      expect(active.className).toContain("animate-[holdem-street-pulse_");
      expect(active.className).not.toContain("holdem-value-pulse");

      for (const [index, step] of steps.entries()) {
        expect(group.children.item(index)).toBe(step);
        expect(step.getAttribute("aria-expanded")).toBe("false");
        expect(step.classList).toContain("cursor-help");
        expect(step.classList).toContain("rounded-sm");
        expect(step.classList).not.toContain("rounded-pill");
        expect(step.classList.contains("holdem-street")).toBe(step === active);
        expect(step.getAttribute("aria-current")).toBe(step === active ? "step" : null);
        expect(step.dataset.testid).toBe(step === active ? "holdem-street" : undefined);
        expect(step.classList.contains("holdem-street--changed")).toBe(
          step === active && street !== "preflop",
        );
      }
    };

    expectCurrent("preflop");

    match = applyAction(applyAction(match, { type: "call" }), { type: "check" });
    ui.render(projectTableView(match, "A"), getLegalActions(match, "A"));
    expectCurrent("flop");
    expect(steps.item(0).classList).toContain("text-ink");
    expect(steps.item(2).classList).toContain("text-ink-muted");

    for (const street of ["turn", "river", "showdown"] as const) {
      match = applyAction(applyAction(match, { type: "check" }), { type: "check" });
      ui.render(projectTableView(match, "A"), getLegalActions(match, "A"));
      expectCurrent(street);
    }

    expect(match.result?.reason).toBe("showdown");
    expect(container.querySelector(".holdem-status--settled")).not.toBeNull();
  });

  it("keeps the table metadata and the focused blinds button across actions", () => {
    const { ui, container } = mountTable();
    ui.render(opening, betting);
    const meta = container.querySelector(".holdem-table-meta");
    const hand = meta?.querySelector(".holdem-hand");
    const blinds = meta?.querySelector<HTMLButtonElement>(".holdem-blinds");
    expect.assert(hand);
    expect.assert(blinds);
    blinds.focus();

    ui.render(facingBet, raising);
    expect(container.querySelector(".holdem-hand")).toBe(hand);
    expect(container.querySelector(".holdem-blinds")).toBe(blinds);
    expect(document.activeElement).toBe(blinds);
  });

  it.each([
    ".holdem-opponents .holdem-blind",
    ".holdem-player .holdem-dealer",
    ".holdem-tracker-category",
  ])("restores focus to the equivalent %s after a bet", (selector) => {
    const { ui, container } = mountTable();
    ui.render(opening, betting);
    const initial = container.querySelector<HTMLButtonElement>(selector);
    expect.assert(initial);
    initial.focus();

    ui.render(facingBet, raising);
    const current = container.querySelector<HTMLButtonElement>(selector);
    expect.assert(current);
    expect(document.activeElement).toBe(current);
    expect(current.dataset.focusKey).toBeTruthy();
    expect(current.dataset.focusKey).toBe(initial.dataset.focusKey);
  });

  it("keeps shortcuts after Escape while leaving Enter and Space to the term button", () => {
    const sound = createSoundPlayer();
    const { ui, button, onMuteChange, onNextHand } = mountTable(sound);
    ui.render(finished, raising);
    const street = button("street");
    street.focus();

    const keydown = (key: string) =>
      street.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

    expect(keydown("Escape")).toBe(false);
    expect(document.activeElement).toBe(street);
    expect(keydown("m")).toBe(false);
    expect(sound.isMuted()).toBe(true);
    expect(onMuteChange).toHaveBeenCalledWith(true);
    expect(keydown("Enter")).toBe(true);
    expect(keydown(" ")).toBe(true);
    expect(onNextHand).not.toHaveBeenCalled();
    expect(keydown("n")).toBe(false);
    expect(onNextHand).toHaveBeenCalledOnce();
  });

  it("allows shortcuts on glossary buttons and protects focused action buttons", () => {
    const { ui, button, onAction, onHintChange, onTrackerChange } = mountTable();
    ui.render(facingBet, raising);
    button("action-call").focus();
    expect(press("f")).toBe(false);
    expect(press("h")).toBe(false);
    expect(onAction).not.toHaveBeenCalled();
    expect(onHintChange).not.toHaveBeenCalled();

    button("street").focus();

    for (const key of ["f", "c", "r", "h", "t", "?"]) {
      expect(press(key)).toBe(true);
    }

    expect(onAction.mock.calls).toEqual([
      [{ type: "fold" }],
      [{ type: "call" }],
      [{ type: "raise", amount: 80 }],
    ]);
    expect(onHintChange).toHaveBeenCalledWith(false);
    expect(onTrackerChange).toHaveBeenCalledWith(false);
    expect(document.activeElement).toBe(button("rules-close"));
  });

  it.each(["ko", "en"])("pins localized table terms and dismisses them safely in %s", (locale) => {
    const { ui, container, button, onAction } = mountTable(undefined, {}, locale);
    ui.render(opening, betting);
    const { terms } = getHoldemLabels(locale);
    const tooltip = container.querySelector<HTMLElement>(".holdem-term-tooltip");
    expect.assert(tooltip);
    expect(tooltip.hidden).toBe(true);

    for (const [name, key] of [
      ["street", "street:flop"],
      ["pot", "table:pot"],
      ["blinds", "table:blinds"],
    ] as const) {
      const trigger = container.querySelector<HTMLButtonElement>(`button.holdem-${name}`);
      expect.assert(trigger);
      expect(trigger.type).toBe("button");
      expect(trigger.dataset.term).toBe(key);
      expect(trigger.getAttribute("aria-expanded")).toBe("false");
      trigger.click();
      expect(trigger.getAttribute("aria-expanded")).toBe("true");
      expect(tooltip.hidden).toBe(false);
      expect(tooltip.querySelector("strong")?.textContent).toBe(terms[key].title);
      expect(tooltip.querySelector("span")?.textContent).toBe(terms[key].badge);
      expect(tooltip.querySelector("p")?.textContent).toBe(terms[key].summary);
    }

    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    document.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(tooltip.hidden).toBe(true);
    expect(onAction).not.toHaveBeenCalled();
    button("street").click();
    expect(tooltip.hidden).toBe(false);
    button("rules-toggle").click();
    expect(tooltip.hidden).toBe(true);
    expect(document.activeElement).toBe(button("rules-close"));
  });

  it("dismisses pinned terms when the room covers the table or the guide opens by key", async () => {
    const { ui, container, button } = mountTable();
    ui.render(opening, betting);
    const tooltip = container.querySelector<HTMLElement>(".holdem-term-tooltip");
    expect.assert(tooltip);
    button("pot").click();
    expect(tooltip.hidden).toBe(false);
    press("?");
    expect(tooltip.hidden).toBe(true);
    press("Escape");
    button("pot").click();
    expect(tooltip.hidden).toBe(false);
    ui.getStageOverlaySlot().replaceChildren(document.createElement("div"));
    await vi.waitFor(() => expect(tooltip.hidden).toBe(true));
  });

  it("설정 팝오버를 연 채 버튼이나 단축키로 규칙 모달을 열면 팝오버를 닫는다", () => {
    const { container, button } = mountTable();
    const settings = button("settings-toggle");
    const popover = container.querySelector<HTMLElement>(".holdem-settings-popover");
    expect.assert(popover);

    for (const openRules of [() => button("rules-toggle").click(), () => press("?")]) {
      settings.click();
      expect(popover.hidden).toBe(false);
      expect(settings.getAttribute("aria-expanded")).toBe("true");

      openRules();
      expect(container.querySelector('[role="dialog"]')).not.toBeNull();
      expect(popover.hidden).toBe(true);
      expect(settings.getAttribute("aria-expanded")).toBe("false");
      button("rules-close").click();
    }
  });

  it("설정 팝오버를 연 채 로비 오버레이가 열리면 팝오버를 닫는다", async () => {
    const { ui, container, button } = mountTable();
    const settings = button("settings-toggle");
    const popover = container.querySelector<HTMLElement>(".holdem-settings-popover");
    expect.assert(popover);
    settings.click();
    expect(popover.hidden).toBe(false);
    expect(settings.getAttribute("aria-expanded")).toBe("true");

    ui.getStageOverlaySlot().append(document.createElement("div"));
    await vi.waitFor(() => expect(popover.hidden).toBe(true));
    expect(settings.getAttribute("aria-expanded")).toBe("false");
  });

  it("makes the table and rail inert only while the lobby covers them", async () => {
    const { ui, container } = mountTable();
    const overlay = ui.getStageOverlaySlot();
    const main = container.querySelector<HTMLElement>(".holdem-main");
    const rail = container.querySelector<HTMLElement>(".holdem-rail");
    expect.assert(main);
    expect.assert(rail);
    expect(main.inert).toBe(false);
    expect(rail.inert).toBe(false);

    overlay.append(document.createElement("button"));
    await vi.waitFor(() => {
      expect(main.inert).toBe(true);
      expect(rail.inert).toBe(true);
    });

    overlay.replaceChildren();
    await vi.waitFor(() => {
      expect(main.inert).toBe(false);
      expect(rail.inert).toBe(false);
    });
  });

  it("rejects inherited terms and shows five example cards for a tracker category", () => {
    const { ui, container } = mountTable();
    ui.render(opening, betting);
    const tooltip = container.querySelector<HTMLElement>(".holdem-term-tooltip");
    expect.assert(tooltip);
    const tracker = container.querySelector(".holdem-tracker-slot");
    expect.assert(tracker);
    const trigger = document.createElement("button");
    tracker.append(trigger);
    trigger.dataset.term = "constructor";
    trigger.click();
    expect(tooltip.hidden).toBe(true);

    const category = tracker.querySelector<HTMLButtonElement>(
      '.holdem-tracker-category[data-term="category:one-pair"]',
    );
    expect.assert(category);
    category.click();
    expect(tooltip.hidden).toBe(false);
    expect(tooltip.querySelector("strong")?.textContent).toBe("One Pair");
    const chips = tooltip.querySelectorAll('[lang="en"]');
    expect(Array.from(chips, (chip) => chip.textContent)).toEqual(["A♠", "A♥", "K♦", "8♣", "3♠"]);
    expect(tooltip.querySelectorAll(".border-caution")).toHaveLength(2);
    ui.setTrackerVisible(false);
    expect(tooltip.hidden).toBe(true);
    ui.dispose();
    expect(tooltip.parentElement).toBeNull();
  });

  it("opens a term tooltip from the viewer hand badge on preflop and flop hands", () => {
    const { ui, container } = mountTable(undefined, {}, "ko");
    const preflopHighCard: SeatTableView = {
      ...opening,
      street: "preflop",
      communityCards: [],
      seats: opening.seats.map((seat) =>
        seat.id === "A"
          ? {
              ...seat,
              holeCards: [
                { rank: 14, suit: "spades" },
                { rank: 7, suit: "diamonds" },
              ],
            }
          : seat,
      ),
    };
    ui.render(preflopHighCard, betting);
    const tooltip = container.querySelector<HTMLElement>(".holdem-term-tooltip");
    const preflopBadge = container.querySelector<HTMLButtonElement>(".holdem-hand-badge");
    expect.assert(tooltip);
    expect.assert(preflopBadge);
    expect(preflopBadge.tagName).toBe("BUTTON");
    expect(preflopBadge.dataset.term).toBe("shape:high-card");
    preflopBadge.click();
    expect(tooltip.hidden).toBe(false);
    expect(tooltip.querySelector("strong")?.textContent).toBe("하이 카드");

    ui.render(
      {
        ...preflopHighCard,
        street: "flop",
        communityCards: [
          { rank: 13, suit: "clubs" },
          { rank: 9, suit: "hearts" },
          { rank: 3, suit: "spades" },
        ],
      },
      betting,
    );
    expect(tooltip.hidden).toBe(true);
    const flopBadge = container.querySelector<HTMLButtonElement>(".holdem-hand-badge");
    expect.assert(flopBadge);
    expect(flopBadge.dataset.term).toBe("category:high-card");
    flopBadge.click();
    expect(tooltip.hidden).toBe(false);
    expect(tooltip.textContent).toContain("족보 10/10 (최하위)");
    expect(tooltip.querySelectorAll('[lang="en"]')).toHaveLength(5);
  });

  it("규칙 대화상자에서 Tab을 길게 눌러도 양방향으로 포커스가 순환한다", () => {
    const { container, button } = mountTable();
    button("rules-toggle").click();
    const last = container.querySelector<HTMLElement>('[role="dialog"] [role="tabpanel"]');
    expect.assert(last);
    last.focus();
    expect(document.activeElement).toBe(last);

    expect(press("Tab", { repeat: true })).toBe(true);
    expect(document.activeElement).toBe(button("rules-close"));
    expect(press("Tab", { repeat: true, shiftKey: true })).toBe(true);
    expect(document.activeElement).toBe(last);
    expect(press("Escape", { repeat: true })).toBe(false);
    expect(document.activeElement).toBe(last);
  });

  it("opens the rules by button or shortcut and restores focus after each dismissal", () => {
    const { container, button } = mountTable();
    const toggle = button("rules-toggle");
    const backdrop = container.querySelector<HTMLElement>('[data-testid="holdem-dialog-backdrop"]');
    expect(toggle.textContent).toBe(getHoldemLabels("en").rules.toggle);
    expect(toggle.getAttribute("aria-haspopup")).toBe("dialog");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");

    toggle.click();
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(button("rules-close"));
    const dialog = backdrop?.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(press("Tab", { shiftKey: true })).toBe(true);
    expect(document.activeElement).toBe(dialog?.querySelector('[role="tabpanel"]'));
    expect(press("Tab")).toBe(true);
    expect(document.activeElement).toBe(button("rules-close"));
    button("rules-tab-hands").click();
    expect(button("rules-tab-hands").getAttribute("aria-selected")).toBe("true");
    expect(press("Escape")).toBe(true);
    expect(backdrop?.childElementCount).toBe(0);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle);

    expect(press("?")).toBe(true);
    const close = button("rules-close");
    close.click();
    expect(backdrop?.childElementCount).toBe(0);
    expect(document.activeElement).toBe(toggle);

    toggle.click();
    close.click();
    expect(document.activeElement).toBe(button("rules-close"));
    backdrop?.click();
    expect(backdrop?.childElementCount).toBe(0);
    expect(document.activeElement).toBe(toggle);
  });

  it("suspends turn and preference shortcuts until the guide closes across renders", () => {
    const {
      ui,
      container,
      button,
      onAction,
      onNextHand,
      onHintChange,
      onTrackerChange,
      onMuteChange,
    } = mountTable();
    ui.render(facingBet, raising);
    expect(press("?")).toBe(true);
    const panel = container.querySelector<HTMLElement>('[role="tabpanel"]');
    panel?.focus();
    expect(document.activeElement).toBe(panel);

    for (const key of ["f", "c", "r", "h", "t", "m"]) {
      expect(press(key)).toBe(false);
    }

    expect(onAction).not.toHaveBeenCalled();
    expect(onHintChange).not.toHaveBeenCalled();
    expect(onTrackerChange).not.toHaveBeenCalled();
    expect(onMuteChange).not.toHaveBeenCalled();

    ui.render(finished, raising);
    expect(press("n")).toBe(false);
    expect(press("Enter")).toBe(false);
    expect(onNextHand).not.toHaveBeenCalled();
    expect(press("?")).toBe(true);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(button("rules-toggle"));
    expect(press("n")).toBe(false);
    button("rules-toggle").blur();
    expect(press("n")).toBe(true);
    expect(onNextHand).toHaveBeenCalledOnce();
  });

  it("keeps the lobby intact and leaves modified shortcuts and text input alone", () => {
    const { ui, button } = mountTable();
    const overlay = ui.getStageOverlaySlot();
    const nickname = document.createElement("input");
    overlay.append(nickname);
    nickname.focus();
    expect(press("?")).toBe(false);
    nickname.blur();
    expect(press("?", { ctrlKey: true })).toBe(false);
    expect(press("?", { metaKey: true })).toBe(false);
    expect(press("?", { altKey: true })).toBe(false);
    expect(press("?", { shiftKey: true })).toBe(true);
    expect(document.activeElement).toBe(button("rules-close"));
    expect(press("?")).toBe(true);
    expect(document.activeElement).toBe(button("rules-toggle"));
    expect(overlay.firstElementChild).toBe(nickname);
    expect(press("h")).toBe(false);
  });

  it("removes the guide and retires its controls on disposal", () => {
    const { ui, container, button } = mountTable();
    const backdrop = container.querySelector(".holdem-dialog-backdrop");
    const toggle = button("rules-toggle");
    toggle.click();
    const hands = button("rules-tab-hands");
    ui.dispose();
    hands.click();
    expect(hands.getAttribute("aria-selected")).toBe("false");
    expect(press("?")).toBe(false);
    toggle.click();
    expect(backdrop?.childElementCount).toBe(0);
  });

  it("toggles only the viewer's made cards and badge without replaying the deal", () => {
    const sound = createSoundPlayer();
    const { ui, container, button, onHintChange } = mountTable(sound);
    ui.render(paired, betting, { isNewHandForced: true });
    const toggle = button("hint-toggle");
    const hinted = () =>
      Array.from(container.querySelectorAll(".holdem-card--hinted"), (card) =>
        card.getAttribute("aria-label"),
      );
    const badge = () => container.querySelector(".holdem-player .holdem-hand-badge");
    expect(toggle.textContent).toBe("Hint");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(hinted()).toEqual([]);
    expect(badge()?.textContent).toBe("One Pair · A");
    expect(container.querySelector(".holdem-opponents .holdem-hand-badge")).toBeNull();
    expect(container.querySelector(".holdem-card--dealt")).not.toBeNull();

    ui.render(paired, betting);
    expect(hinted()).toEqual(["A of clubs", "A of hearts"]);

    toggle.click();
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(hinted()).toEqual([]);
    expect(badge()).toBeNull();
    expect(container.querySelector(".holdem-tracker-hand")?.textContent).toBe("One Pair · A");
    expect(container.querySelector(".holdem-card--dealt")).toBeNull();

    expect(press("H")).toBe(true);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(hinted()).toEqual(["A of clubs", "A of hearts"]);
    expect(badge()?.textContent).toBe("One Pair · A");
    expect(container.querySelector(".holdem-card--dealt")).toBeNull();
    expect(sound.playShuffle).not.toHaveBeenCalled();
    expect(sound.playDeal).not.toHaveBeenCalled();
    expect(sound.playTurnCue).not.toHaveBeenCalled();
    expect(sound.playUiClick).not.toHaveBeenCalled();
    ui.setHintEnabled(false);
    expect(badge()).toBeNull();
    expect(onHintChange.mock.calls).toEqual([[false], [true]]);
  });

  it("힌트를 끄고 언어를 바꿔도 현재 스트리트의 마지막 액션을 좌석에 유지한다", () => {
    const { ui, container } = mountTable();
    const callout = () => container.querySelector(".holdem-opponents .holdem-callout--persisted");

    ui.render(facingBet, raising);
    expect(callout()?.textContent).toBe("Bet 40");

    ui.setHintEnabled(false);
    expect(callout()?.textContent).toBe("Bet 40");

    ui.setLocale("ko");
    expect(callout()?.textContent).toBe("베팅 40");
    expect(callout()?.closest(".holdem-seat--acted")).toBeNull();
  });

  it("toggles the tracker independently and restores the latest hand without touching the table", () => {
    const sound = createSoundPlayer();
    const { ui, container, button, onTrackerChange } = mountTable(sound);
    ui.render(paired, betting, { isTransitionEnabled: false });
    const toggle = button("tracker-toggle");
    const slot = container.querySelector(".holdem-tracker-slot");
    const card = container.querySelector(".holdem-player .holdem-card--hinted");
    expect(card).not.toBeNull();
    expect(toggle.textContent).toBe("Tracker");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(slot?.querySelector(".holdem-tracker")).not.toBeNull();
    sound.cancelPending.mockClear();

    toggle.click();
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(slot?.matches(":empty")).toBe(true);
    expect(container.querySelector(".holdem-player .holdem-card--hinted")).toBe(card);
    expect(container.querySelector(".holdem-hand-badge")?.textContent).toBe("One Pair · A");
    expect(sound.cancelPending).not.toHaveBeenCalled();

    ui.render(finished, raising);
    expect(slot?.matches(":empty")).toBe(true);
    const winner = container.querySelector(".holdem-seat--winner");
    expect(press("T")).toBe(true);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(slot?.querySelector(".holdem-tracker-empty")?.textContent).toBe("No active hand.");
    expect(container.querySelector(".holdem-seat--winner")).toBe(winner);
    expect(sound.playShowdown).toHaveBeenCalledOnce();
    expect(sound.playUiClick).not.toHaveBeenCalled();
    ui.setTrackerVisible(false);
    expect(slot?.matches(":empty")).toBe(true);
    expect(onTrackerChange.mock.calls).toEqual([[false], [true]]);
  });

  it("clears the previous viewer's analysis when spectating even with exposed cards", () => {
    const { ui, container } = mountTable();
    ui.render(paired, betting);
    expect(container.querySelector(".holdem-tracker-hand")?.textContent).toBe("One Pair · A");

    ui.setTrackerVisible(false);
    ui.render({ ...paired, viewerSeatId: null }, betting);
    ui.setTrackerVisible(true);
    expect(container.querySelector(".holdem-card--hinted, .holdem-hand-badge")).toBeNull();
    expect(container.querySelector(".holdem-tracker-empty")?.textContent).toBe("No active hand.");
  });

  it("keeps speed and sound controls in sync without echoing programmatic changes", () => {
    const sound = createSoundPlayer();
    const { ui, container, button, onSpeedChange, onMuteChange } = mountTable(sound);
    ui.render(opening, betting);
    expect(container.querySelectorAll("input")).toHaveLength(1);
    expect(
      container.querySelector('[data-testid="holdem-speed"]')?.getAttribute("aria-label"),
    ).toBe("Speed");
    expect(button("speed-normal").getAttribute("aria-pressed")).toBe("true");

    for (const speed of ["slow", "normal", "fast"]) {
      button(`speed-${speed}`).click();
      expect(container.querySelector(".holdem-app")?.getAttribute("data-speed")).toBe(speed);
      expect(container.querySelectorAll('.holdem-speed [aria-pressed="true"]')).toHaveLength(1);
      expect(button(`speed-${speed}`).getAttribute("aria-pressed")).toBe("true");
    }

    expect(onSpeedChange.mock.calls).toEqual([["slow"], ["normal"], ["fast"]]);
    expect(sound.playUiClick).toHaveBeenCalledTimes(3);

    const toggle = button("sound-toggle");
    expect(toggle.getAttribute("aria-label")).toBe("Sound on");
    expect(toggle.querySelector(".holdem-sound-label")?.classList).toContain("sr-only");
    expect(toggle.textContent).toBe("Sound on");
    expect(toggle.querySelector(".holdem-sound-icon")?.getAttribute("aria-hidden")).toBe("true");
    const icon = toggle.querySelector(".holdem-sound-icon svg")?.outerHTML;
    expect(icon).toBeDefined();
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    toggle.click();
    expect(sound.isMuted()).toBe(true);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(toggle.getAttribute("aria-label")).toBe("Muted");
    expect(toggle.querySelector(".holdem-sound-label")?.classList).toContain("sr-only");
    expect(toggle.textContent).toBe("Muted");
    const mutedIcon = toggle.querySelector(".holdem-sound-icon svg");
    expect.assert(mutedIcon);
    expect(mutedIcon.outerHTML).not.toBe(icon);
    expect(sound.playUiClick).toHaveBeenCalledTimes(3);
    expect(press("M")).toBe(true);
    expect(sound.isMuted()).toBe(false);
    expect(toggle.textContent).toBe("Sound on");
    expect(sound.playUiClick).toHaveBeenCalledTimes(4);
    expect(sound.unlock).toHaveBeenCalledTimes(4);
    ui.setSpeed("slow");
    ui.setMuted(true);
    expect(button("speed-slow").getAttribute("aria-pressed")).toBe("true");
    expect(toggle.textContent).toBe("Muted");
    expect(onSpeedChange).toHaveBeenCalledTimes(3);
    expect(onMuteChange.mock.calls).toEqual([[true], [false]]);
  });

  it.each(["pointerdown", "keydown"])(
    "dispose 후 기존 테이블의 %s 입력으로 소리를 활성화하지 않는다",
    (type) => {
      const sound = createSoundPlayer();
      const { ui, button } = mountTable(sound);
      ui.render(opening, betting);
      const target = button("quick-half");

      target.dispatchEvent(new Event(type));
      expect(sound.unlock).toHaveBeenCalledOnce();

      ui.dispose();
      expect(target.isConnected).toBe(false);
      target.dispatchEvent(new Event(type));
      expect(sound.unlock).toHaveBeenCalledOnce();
    },
  );

  it("unlocks on table gestures and acknowledges sizing and match controls", () => {
    const sound = createSoundPlayer();
    const { ui, button } = mountTable(sound);
    ui.render(opening, betting);
    const target = button("quick-half");
    target.addEventListener("pointerdown", (event) => event.stopPropagation());
    target.addEventListener("keydown", (event) => event.stopPropagation());
    target.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true }));
    expect(sound.unlock).toHaveBeenCalledTimes(2);

    for (const name of ["quick-half", "quick-pot", "quick-max", "new-match", "seat-count-2"]) {
      button(name).click();
    }

    ui.render(finished, raising);
    button("next-hand").click();
    expect(sound.playUiClick).toHaveBeenCalledTimes(6);
    expect(sound.unlock).toHaveBeenCalledTimes(8);
  });

  it("deals the first view silently and only cues fresh actions, cards and turns", () => {
    const sound = createSoundPlayer();
    const { ui, container } = mountTable(sound);
    ui.render(opening, betting);
    expect(container.querySelectorAll(".holdem-hole .holdem-card--dealt")).toHaveLength(4);
    expect(
      container
        .querySelector<HTMLElement>(".holdem-player .holdem-card:nth-child(2)")
        ?.style.getPropertyValue("--deal-delay"),
    ).toBe("80ms");
    expect(sound.playShuffle).not.toHaveBeenCalled();
    expect(sound.playDeal).not.toHaveBeenCalled();
    expect(sound.playTurnCue).not.toHaveBeenCalled();
    expect(sound.playCheck).not.toHaveBeenCalled();
    expect(sound.playUiClick).not.toHaveBeenCalled();

    const checking: SeatTableView = {
      ...opening,
      actingSeatId: "B",
      log: [
        ...opening.log,
        {
          street: "flop",
          actorId: "A",
          actorName: "Alice",
          action: { type: "check" },
          chipsDelta: 0,
        },
      ],
    };
    ui.render(checking, betting);
    expect(sound.playCheck).toHaveBeenCalledOnce();
    const thinking = container.querySelector(".holdem-seat--thinking .holdem-thinking");
    expect(thinking?.hasAttribute("aria-label")).toBe(false);
    expect(thinking?.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(3);
    expect(thinking?.querySelector(".holdem-sr-only:last-child")?.textContent).toBe("Thinking");
    expect(container.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(container.querySelector(".holdem-seat--acted .holdem-callout")?.textContent).toBe(
      "Check",
    );
    expect(container.querySelector(".holdem-card--dealt")).toBeNull();

    const bet = { ...facingBet, log: [...checking.log, ...facingBet.log] };
    ui.render(bet, raising);
    expect(sound.playChips).toHaveBeenCalledWith("bet");
    expect(sound.playTurnCue).toHaveBeenCalledOnce();
    expect(container.querySelector(".holdem-thinking")).toBeNull();
    expect(container.querySelector(".holdem-pot--pulse")).not.toBeNull();
    expect(container.querySelector(".holdem-opponents .holdem-stack--changed")?.textContent).toBe(
      "900",
    );
    expect(container.querySelector('[data-testid="holdem-action-callout"]')?.textContent).toBe(
      "Bet 40",
    );
    expect(
      container.querySelector(".holdem-entry--latest:first-child .holdem-decision")?.textContent,
    ).toBe("Bet 40");
    ui.render(bet, raising);
    expect(sound.playChips).toHaveBeenCalledOnce();
    expect(sound.playTurnCue).toHaveBeenCalledOnce();
    expect(container.querySelector(".holdem-callout:not(.holdem-callout--persisted)")).toBeNull();
    expect(container.querySelector('[data-testid="holdem-action-callout"]')).toBeNull();
    expect(
      container.querySelector(".holdem-entry--latest, .holdem-card--dealt, .holdem-pot--pulse"),
    ).toBeNull();
    expect(container.querySelector(".holdem-callout--persisted")).not.toBeNull();

    ui.render(
      {
        ...bet,
        log: [
          ...bet.log,
          {
            street: "flop",
            actorId: "A",
            actorName: "Alice",
            action: { type: "raise", amount: 80 },
            chipsDelta: 40,
          },
        ],
      },
      raising,
    );
    expect(sound.playChips.mock.calls).toEqual([["bet"], ["bet"]]);
    expect(container.querySelector('[data-testid="holdem-action-callout"]')?.textContent).toBe(
      "Raise 80",
    );
    ui.setSpeed("fast");
    ui.render({ ...opening, handNumber: 2, communityCards: [], log: [] }, betting);
    expect(sound.playShuffle).toHaveBeenCalledOnce();
    expect(sound.playDeal.mock.calls).toEqual([[2, 65, 120]]);
  });

  it.each([
    { handNumber: 2, isNewHandForced: false },
    { handNumber: 1, isNewHandForced: true },
  ])(
    "cancels pending cues before shuffling hand #$handNumber",
    ({ handNumber, isNewHandForced }) => {
      const sound = createSoundPlayer();
      const { ui } = mountTable(sound);
      ui.render(opening, betting);
      sound.cancelPending.mockClear();
      ui.render(facingBet, raising);
      expect(sound.cancelPending).not.toHaveBeenCalled();

      ui.render({ ...facingBet, handNumber }, raising, { isNewHandForced });
      expect(sound.cancelPending).toHaveBeenCalledBefore(sound.playShuffle);
      expect(sound.playDeal).toHaveBeenCalled();
    },
  );

  it("uses a suppressed view as the baseline for subsequent turns", () => {
    const sound = createSoundPlayer();
    const { ui, container } = mountTable(sound);
    ui.render({ ...opening, street: "preflop", communityCards: [], log: [] }, betting);
    sound.cancelPending.mockClear();
    ui.render(opening, betting, { isTransitionEnabled: false, isNewHandForced: true });
    expect(sound.cancelPending).toHaveBeenCalledOnce();
    expect(container.querySelectorAll(".holdem-board .holdem-card")).toHaveLength(3);
    expect(container.querySelector(".holdem-card--dealt, .holdem-street--changed")).toBeNull();
    ui.render(opening, betting);
    expect(sound.playShuffle).not.toHaveBeenCalled();
    expect(sound.playDeal).not.toHaveBeenCalled();
    expect(sound.playCheck).not.toHaveBeenCalled();
  });

  it("keeps rendering and handling gestures and shortcuts when audio fails", () => {
    const sound = createSoundPlayer();
    const fail = () => {
      throw new Error("Audio unavailable");
    };
    sound.setMuted.mockImplementation(fail);
    sound.isMuted.mockImplementation(fail);
    sound.cancelPending.mockImplementation(fail);
    sound.unlock.mockImplementation(fail);
    sound.playUiClick.mockImplementation(fail);
    sound.playShuffle.mockImplementation(fail);
    const { ui, button, onAction, onMuteChange, onNewMatch } = mountTable(sound);
    ui.render(opening, betting);
    ui.render({ ...facingBet, handNumber: 2 }, raising);
    expect(sound.playShuffle).toHaveBeenCalledOnce();
    button("new-match").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    button("new-match").click();
    expect(onNewMatch).toHaveBeenCalledOnce();
    expect(press("m")).toBe(true);
    expect(press("m")).toBe(true);
    expect(onMuteChange.mock.calls).toEqual([[true], [false]]);
    expect(press("c")).toBe(true);
    expect(onAction).toHaveBeenCalledWith({ type: "call" });
    expect(() => ui.dispose()).toThrow("Audio unavailable");
  });

  it("deals only newly revealed board cards across ordinary streets", () => {
    const sound = createSoundPlayer();
    const { ui, container } = mountTable(sound);
    ui.render({ ...opening, street: "preflop", communityCards: [], log: [] }, betting);
    ui.render(opening, betting);
    expect(sound.playDeal.mock.calls).toEqual([
      [1, 0, 0],
      [1, 0, 110],
      [1, 0, 220],
    ]);
    ui.render(
      {
        ...opening,
        street: "turn",
        communityCards: [...opening.communityCards, { rank: 10, suit: "clubs" }],
      },
      betting,
    );
    expect(sound.playDeal).toHaveBeenCalledTimes(4);
    expect(sound.playDeal).toHaveBeenLastCalledWith(1, 0, 0);
    const dealt = container.querySelectorAll(".holdem-board .holdem-card--dealt");
    expect(dealt).toHaveLength(1);
    expect(dealt[0]?.getAttribute("aria-label")).toBe("10 of clubs");
  });

  it.each([
    { viewerId: "A", hasViewerWon: false },
    { viewerId: "B", hasViewerWon: true },
  ])("synchronizes the runout and payout for viewer $viewerId", ({ viewerId, hasViewerWon }) => {
    const sound = createSoundPlayer();
    const { ui, container, button, onNewMatch } = mountTable(sound);
    const { initial, shoved, showdown } = createAllInViews(viewerId);
    ui.render(initial, raising);
    ui.render(shoved, raising);
    expect(container.querySelector(".holdem-table--allin")).not.toBeNull();
    expect(container.querySelector(".holdem-callout--allin")?.textContent).toBe("All-in 930");
    expect(sound.playChips).toHaveBeenCalledWith("all-in");
    ui.setSpeed("fast");
    ui.render(showdown, raising);
    expect(container.querySelector(".holdem-card--hinted, .holdem-hand-badge")).toBeNull();
    expect(container.querySelectorAll(".holdem-card--winner")).toHaveLength(5);
    expect(container.querySelector(".holdem-tracker-total")?.textContent).toBe("River complete");
    expect(container.querySelector(".holdem-tracker-unseen")?.textContent).toBe("45 unseen");
    expect(container.querySelector(".holdem-table--allin")).toBeNull();
    expect(container.querySelector(".holdem-street--changed")).not.toBeNull();
    expectOpponentFlips(container, "45ms", "220ms");
    const board = container.querySelectorAll<HTMLElement>(".holdem-board .holdem-card--dealt");
    expect(Array.from(board, (card) => card.style.getPropertyValue("--deal-delay"))).toEqual([
      "330ms",
      "395ms",
      "460ms",
      "690ms",
      "1050ms",
    ]);
    expectSettlementDelay(container, "1330ms");
    expect(container.querySelector(".holdem-match-summary")).not.toBeNull();
    button("rematch").click();
    expect(onNewMatch).toHaveBeenCalledOnce();
    expect(sound.playChips.mock.calls).toEqual([["all-in"], ["call"]]);
    expect(sound.playDeal.mock.calls).toEqual([
      [1, 0, 0],
      [1, 0, 45],
      [1, 0, 330],
      [1, 0, 395],
      [1, 0, 460],
      [1, 0, 690],
      [1, 0, 1050],
    ]);
    expect(sound.playShowdown.mock.calls).toEqual([[hasViewerWon, 1330]]);

    const flip = container.querySelector(".holdem-opponents .holdem-card--reveal");
    const player = container.querySelector(".holdem-player .holdem-seat");
    const status = container.querySelector(".holdem-status");
    const summary = container.querySelector(".holdem-match-summary");
    sound.cancelPending.mockClear();

    ui.render(showdown, raising);
    expect(container.querySelector(".holdem-opponents .holdem-card--reveal")).toBe(flip);
    expect(container.querySelector(".holdem-player .holdem-seat")).toBe(player);
    expect(container.querySelector(".holdem-board .holdem-card--dealt")).toBe(board[0]);
    expect(container.querySelector(".holdem-status")).toBe(status);
    expect(container.querySelector(".holdem-match-summary")).toBe(summary);
    expectOpponentFlips(container, "45ms", "220ms");
    expectSettlementDelay(container, "1330ms");
    expect(sound.cancelPending).not.toHaveBeenCalled();
    expect(sound.playShowdown).toHaveBeenCalledOnce();
    expect(sound.playDeal).toHaveBeenCalledTimes(7);
  });

  it("cancels pending sounds and settles immediately when H interrupts a reveal", () => {
    const sound = createSoundPlayer();
    const { ui, container } = mountTable(sound);
    const { shoved, showdown } = createAllInViews("A");
    ui.render(shoved, raising);
    ui.render(showdown, raising);
    expectOpponentFlips(container, "70ms", "340ms");
    expectSettlementDelay(container, "2300ms");

    for (const key of ["H", "h"]) {
      sound.cancelPending.mockClear();
      expect(press(key)).toBe(true);
      expect(sound.cancelPending).toHaveBeenCalledOnce();
      expect(container.querySelector(".holdem-card--reveal, .holdem-card--dealt")).toBeNull();
      expect(container.querySelector<HTMLElement>(".holdem-status")?.style.animationName).toBe(
        "none",
      );
      expectSettlementDelay(container, "");
      expect(sound.playShowdown).toHaveBeenCalledOnce();
      expect(sound.playDeal).toHaveBeenCalledTimes(7);
    }

    expect(container.querySelector(".holdem-card--hinted, .holdem-hand-badge")).toBeNull();
    expect(container.querySelector<HTMLElement>(".holdem-card--winner")?.style.animationName).toBe(
      "none",
    );
    expect(container.querySelector(".holdem-tracker-total")?.textContent).toBe("River complete");
  });

  it("waits for the opponent's flips before settling a river call without another deal", () => {
    const sound = createSoundPlayer();
    const { ui, container, button, onNextHand } = mountTable(sound);
    const match = createMatch([viewer, opponent], undefined, () => 0.5);
    let state = applyAction(match, { type: "call" });

    // 프리플롭에서 빅 블라인드가 한 번, 플롭과 턴에서 두 명이 한 번씩 체크하면 리버로 넘어갑니다.
    for (let index = 0; index < 5; index++) {
      state = applyAction(state, { type: "check" });
    }

    const riverBet = applyAction(state, { type: "bet", amount: 40 });
    ui.render(projectTableView(riverBet, "A"), raising);
    expect(container.querySelectorAll(".holdem-board .holdem-card")).toHaveLength(5);

    const showdown = projectTableView(applyAction(riverBet, { type: "call" }), "A");
    ui.render(showdown, raising);
    expectOpponentFlips(container, "70ms", "340ms");
    expect(container.querySelector(".holdem-board .holdem-card--dealt")).toBeNull();
    expectSettlementDelay(container, "750ms");
    const summary = container.querySelector(".holdem-hand-summary");
    expect(summary).not.toBeNull();
    button("next-hand").click();
    expect(onNextHand).toHaveBeenCalledOnce();

    ui.render({ ...showdown }, raising, {
      canAdvanceHand: false,
      isSoloControlsVisible: false,
      waitingMessage: "Waiting for host",
      statusMessage: "Connected",
    });
    expect(container.querySelector(".holdem-next-hand")).toBeNull();
    expect(container.querySelector(".holdem-dock-status")?.textContent).toBe("Waiting for host");
    expect(container.querySelector(".holdem-status")?.textContent).toBe("Connected");
    expect(button("new-match").hidden).toBe(true);
    expect(container.querySelector(".holdem-hand-summary")).toBe(summary);
    expectOpponentFlips(container, "70ms", "340ms");
    expectSettlementDelay(container, "750ms");
    expect(sound.playDeal.mock.calls).toEqual([
      [1, 0, 0],
      [1, 0, 70],
    ]);
    expect(sound.playShowdown.mock.calls).toEqual([[false, 750]]);
  });

  it("shows the cards and plays board and settlement sounds immediately with reduced motion", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
    }));
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    const sound = createSoundPlayer();
    const { ui, container } = mountTable(sound);
    const { shoved, showdown } = createAllInViews("A");

    ui.render(shoved, raising);
    ui.render(showdown, raising);

    expect(container.querySelector(".holdem-card--reveal, .holdem-card--back")).toBeNull();
    expect(container.querySelectorAll(".holdem-opponents .holdem-card")).toHaveLength(2);
    const board = container.querySelectorAll<HTMLElement>(".holdem-board .holdem-card--dealt");
    expect(Array.from(board, (card) => card.style.getPropertyValue("--deal-delay"))).toEqual([
      "0ms",
      "0ms",
      "0ms",
      "0ms",
      "0ms",
    ]);
    expectSettlementDelay(container, "");
    expect(sound.playDeal.mock.calls).toEqual(Array.from({ length: 5 }, () => [1, 0, 0]));
    expect(sound.playShowdown.mock.calls).toEqual([[false, 0]]);
  });

  it("plays a fold and immediate settlement, but never replays an initial result", () => {
    const sound = createSoundPlayer();
    const { ui } = mountTable(sound);
    ui.render(finished, raising);
    expect(sound.playShowdown).not.toHaveBeenCalled();
    ui.render(facingBet, raising);
    ui.render(
      {
        ...finished,
        log: [
          ...facingBet.log,
          {
            street: "flop",
            actorId: "A",
            actorName: "Alice",
            action: { type: "fold" },
            chipsDelta: 0,
          },
        ],
      },
      raising,
    );
    expect(sound.playFold).toHaveBeenCalledOnce();
    expect(sound.playShowdown.mock.calls).toEqual([[false, 0]]);
  });

  it("테이블 연결이 실패하면 전역 리스너와 관찰자를 중단하고 자체 사운드 엔진을 해제한다", () => {
    const container = document.createElement("div");
    const failure = new Error("Cannot append table");
    const onNewMatch = vi.fn<() => void>();
    const append = vi.spyOn(container, "append").mockImplementation((...nodes) => {
      container.replaceChildren(...nodes);
      container.querySelector<HTMLButtonElement>(".holdem-rules-toggle")?.click();
      throw failure;
    });
    onTestFinished(() => append.mockRestore());
    const listen = vi.spyOn(window, "addEventListener");
    onTestFinished(() => listen.mockRestore());
    const observe = vi.spyOn(MutationObserver.prototype, "observe");
    onTestFinished(() => observe.mockRestore());
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
    onTestFinished(() => disconnect.mockRestore());
    const dispose = vi.spyOn(HoldemSoundEngine.prototype, "dispose");
    onTestFinished(() => dispose.mockRestore());

    expect(() => {
      new HoldemTableUi(container, {
        callbacks: {
          onAction: vi.fn<() => void>(),
          onNewMatch,
          onNextHand: vi.fn<() => void>(),
        },
      });
    }).toThrow(failure);

    expect(container.childElementCount).toBe(0);
    const root = append.mock.calls[0]?.[0];
    expect.assert(root instanceof HTMLElement);
    expect(root.querySelector(".holdem-dialog-backdrop, .holdem-rules-toggle")).toBeNull();
    const restart = root.querySelector<HTMLButtonElement>(".holdem-new-match");
    expect.assert(restart);
    restart.click();
    expect(onNewMatch).not.toHaveBeenCalled();
    expect(press("Escape")).toBe(false);

    const resize = listen.mock.calls.find(([type]) => type === "resize")?.[2];
    expect(resize).toMatchObject({ signal: { aborted: true } });
    expect(observe).toHaveBeenCalled();
    for (const observer of observe.mock.contexts) {
      expect(disconnect.mock.contexts).toContain(observer);
    }
    expect(dispose).toHaveBeenCalledOnce();
  });

  it("테이블 연결과 툴팁 정리가 모두 실패해도 루트를 제거하고 오류 순서를 보존한다", () => {
    const container = document.createElement("div");
    const connectionError = new Error("Cannot attach table");
    const tooltipError = new Error("Cannot dispose tooltip");
    const append = container.append.bind(container);
    const attach = vi.spyOn(container, "append");
    onTestFinished(() => attach.mockRestore());
    attach.mockImplementationOnce((...nodes) => {
      append(...nodes);
      throw connectionError;
    });
    const disposeTooltip = vi.spyOn(HoldemTermTooltip.prototype, "dispose");
    onTestFinished(() => disposeTooltip.mockRestore());
    disposeTooltip.mockImplementationOnce(function (this: HoldemTermTooltip) {
      disposeTooltip.mockRestore();
      this.dispose();
      throw tooltipError;
    });
    const disposeSound = vi.spyOn(HoldemSoundEngine.prototype, "dispose");
    onTestFinished(() => disposeSound.mockRestore());

    let failure: unknown;
    try {
      new HoldemTableUi(container, {
        callbacks: {
          onAction: vi.fn<() => void>(),
          onNewMatch: vi.fn<() => void>(),
          onNextHand: vi.fn<() => void>(),
        },
      });
    } catch (error) {
      failure = error;
    }

    expect.assert(failure instanceof AggregateError);
    expect(failure.errors).toHaveLength(2);
    expect(failure.errors[0]).toBe(connectionError);
    expect(failure.errors[1]).toBe(tooltipError);
    expect(container.childElementCount).toBe(0);
    expect(disposeSound).toHaveBeenCalledOnce();
  });

  it("사운드 getter를 한 번만 읽어 처음 받은 재생기를 사용하고 소유권을 유지한다", () => {
    const borrowed = createSoundPlayer();
    const readSound = vi
      .fn<() => HoldemSoundPlayer>(() => createSoundPlayer())
      .mockReturnValueOnce(borrowed);
    const ui = new HoldemTableUi(document.createElement("div"), {
      get sound() {
        return readSound();
      },
      callbacks: {
        onAction: vi.fn<() => void>(),
        onNewMatch: vi.fn<() => void>(),
        onNextHand: vi.fn<() => void>(),
      },
    });
    onTestFinished(() => ui.dispose());
    ui.dispose();

    expect(readSound).toHaveBeenCalledOnce();
    expect(borrowed.cancelPending).toHaveBeenCalledOnce();
    expect(borrowed.dispose).not.toHaveBeenCalled();
  });

  it("cancels pending audio once and releases only the internally created player", () => {
    const dispose = vi.spyOn(HoldemSoundEngine.prototype, "dispose");
    onTestFinished(() => dispose.mockRestore());
    const sound = createSoundPlayer();
    const borrowed = mountTable(sound);
    const { shoved, showdown } = createAllInViews("A");
    borrowed.ui.render(shoved, raising);
    borrowed.ui.render(showdown, raising);
    expect(sound.playShowdown).toHaveBeenCalledWith(false, 2300);
    sound.cancelPending.mockClear();

    borrowed.ui.dispose();
    borrowed.ui.dispose();
    expect(sound.cancelPending).toHaveBeenCalledOnce();
    expect(sound.dispose).not.toHaveBeenCalled();

    const owned = mountTable();
    owned.ui.dispose();
    owned.ui.dispose();
    expect(dispose).toHaveBeenCalledOnce();
  });

  it("예약 취소와 루트 제거가 실패하면 두 오류를 보존하고 테이블만 분리한다", () => {
    const sound = createSoundPlayer();
    const { ui, container } = mountTable(sound);
    const root = container.firstElementChild;
    expect.assert(root);
    const sibling = document.createElement("div");
    container.append(sibling);
    const audioError = new Error("Cannot cancel audio");
    const removeError = new Error("Cannot remove table");
    sound.cancelPending.mockImplementationOnce(() => {
      throw audioError;
    });
    const remove = vi.spyOn(root, "remove");
    onTestFinished(() => remove.mockRestore());
    remove.mockImplementationOnce(() => {
      throw removeError;
    });

    let failure: unknown;
    try {
      ui.dispose();
    } catch (error) {
      failure = error;
    }

    expect.assert(failure instanceof AggregateError);
    expect(failure.errors).toEqual([audioError, removeError]);
    expect(Array.from(container.children)).toEqual([sibling]);
    expect(sound.dispose).not.toHaveBeenCalled();
  });

  it("finishes removing the table even if its own player fails to close", () => {
    const dispose = vi.spyOn(HoldemSoundEngine.prototype, "dispose");
    onTestFinished(() => dispose.mockRestore());
    const failure = new Error("Audio cleanup failed");
    dispose.mockImplementationOnce(() => {
      throw failure;
    });
    const { ui, container } = mountTable();
    ui.render(opening, betting);
    expect(() => ui.dispose()).toThrow(failure);
    expect(dispose).toHaveBeenCalledOnce();
    expect(container.childElementCount).toBe(0);
    expect(press("c")).toBe(false);
  });

  it("removes private cards when the viewer changes and renders only opaque backs", () => {
    const { ui, container } = mountTable();
    ui.render(
      {
        ...opening,
        viewerSeatId: "B",
        seats: [
          { ...viewer, holeCards: null },
          {
            ...opponent,
            holeCards: [
              { rank: 12, suit: "clubs" },
              { rank: 11, suit: "clubs" },
            ],
          },
        ],
      },
      betting,
    );
    expect(container.querySelector(".holdem-player .holdem-hole")?.textContent).toBe("QJ");
    expect(container.querySelector(".holdem-controls button")).toBeNull();

    ui.render(facingBet, raising);

    const faces = container.querySelectorAll(".holdem-player .holdem-card");
    expect(Array.from(faces, (card) => card.getAttribute("aria-label"))).toEqual([
      "A of hearts",
      "K of spades",
    ]);
    expect(container.querySelector(".holdem-player .holdem-name")?.textContent).toBe("Alice");
    expect(container.querySelector(".holdem-opponents .holdem-name")?.textContent).toBe("Bob");
    const backs = container.querySelectorAll(".holdem-opponents .holdem-card--back");
    expect(backs).toHaveLength(2);

    for (const back of backs) {
      expect(back.getAttribute("aria-label")).toBe("Face down");
      expect(back.textContent).toBe("");
      expect(back.childElementCount).toBe(0);
    }

    expect(container.outerHTML).not.toMatch(/clubs|Qc|Jc|QJ/u);
    expect(container.querySelectorAll(".holdem-board .holdem-card")).toHaveLength(3);
    expect(container.querySelectorAll(".holdem-empty-card")).toHaveLength(2);
    expect(container.querySelector(".holdem-history .holdem-decision")?.textContent).toBe("Bet 40");
  });

  it("keeps the toolbar slots and updates selection, status and match permissions", () => {
    const { ui, container, button, onNewMatch, onSeatCountChange } = mountTable();
    const extra = ui.getToolbarExtraSlot();
    const overlay = ui.getStageOverlaySlot();
    const mode = document.createElement("span");
    extra.append(mode);
    expect(button("seat-count-4").getAttribute("aria-pressed")).toBe("true");

    ui.render(opening, betting);
    expect(container.querySelector('[data-testid="holdem-app"]')?.getAttribute("lang")).toBe("en");
    expect(container.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe("Players");
    expect(container.querySelector('[role="status"]')?.textContent).toBe("Your turn");
    expect(button("seat-count-2").getAttribute("aria-pressed")).toBe("true");
    expect(button("seat-count-4").getAttribute("aria-pressed")).toBe("false");
    button("seat-count-6").click();
    button("new-match").click();
    expect(onSeatCountChange).toHaveBeenCalledWith(6);
    expect(onNewMatch).toHaveBeenCalledTimes(1);

    ui.render(facingBet, raising, { canStartNewMatch: false, statusMessage: "<Waiting>" });
    expect(button("new-match").disabled).toBe(true);
    expect(button("seat-count-6").disabled).toBe(true);
    expect(container.querySelector('[role="status"]')?.textContent).toBe("<Waiting>");
    expect(container.querySelector('[data-testid="holdem-toolbar-extra"]')).toBe(extra);
    expect(extra.firstElementChild).toBe(mode);
    expect(container.querySelector('[data-testid="holdem-overlay"]')).toBe(overlay);
    expect(container.querySelector('[data-testid="holdem-street"]')?.textContent).toBe("Flop");
    expect(container.querySelector('[data-testid="holdem-pot"]')?.textContent).toBe("Pot 160");
  });

  it("내 차례에는 테이블을 강조하고 중앙에는 경고와 정산 결과만 표시한다", () => {
    const { ui, container } = mountTable();
    ui.render(opening, betting);
    const table = container.querySelector(".holdem-table");
    expect.assert(table);
    const status = table.querySelector('.holdem-status[role="status"]');
    expect.assert(status);
    expect(table.classList).toContain("holdem-table--your-turn");
    expect(status.classList).toContain("holdem-status--routine");
    expect(status.textContent).toBe("Your turn");

    ui.render({ ...opening, actingSeatId: "B" }, betting);
    expect(table.classList).not.toContain("holdem-table--your-turn");
    expect(status.classList).toContain("holdem-status--routine");
    expect(status.textContent).toBe("To act - Bob");

    ui.render(opening, betting);
    expect(table.classList).toContain("holdem-table--your-turn");
    ui.render(opening, betting, { statusMessage: "Waiting" });
    expect(table.classList).toContain("holdem-table--your-turn");
    expect(status.classList).not.toContain("holdem-status--routine");
    expect(status.textContent).toBe("Waiting");

    ui.render(facingBet, raising);
    expect(table.classList).toContain("holdem-table--your-turn");
    expect(status.classList).toContain("holdem-status--routine");
    expect(status.textContent).toBe("Your turn");
    ui.render(finished, raising);
    expect(table.classList).not.toContain("holdem-table--your-turn");
    expect(status.classList).not.toContain("holdem-status--routine");
    expect(status.classList).toContain("holdem-status--settled");
    expect(status.classList).toContain("[&.holdem-status--settled]:bg-positive");
  });

  it("centers the board and matching status between the opponents and the viewer", () => {
    const { ui, container } = mountTable();

    for (const view of [opening, finished]) {
      ui.render(view, betting);
      const table = container.querySelector(".holdem-table");
      expect(table?.classList).toContain("grid");
      expect(table?.classList).toContain("grid-rows-[auto_auto_1fr_auto]");
      expect(table?.classList).not.toContain("justify-evenly");
      expect(table?.children).toHaveLength(4);
      const center = table?.querySelector(
        ":scope > .holdem-table-meta:first-child + .holdem-opponents + .holdem-center",
      );
      expect(center?.classList).toContain("w-full");
      expect(center?.classList).toContain("self-center");
      const summary = center?.querySelector(".holdem-streets + .holdem-pot")?.parentElement;
      expect(summary?.classList).toContain("flex");
      expect(summary?.classList).toContain("flex-wrap");
      expect(summary?.classList).not.toContain("max-lg:contents");

      for (const selector of [".holdem-board", ".holdem-status"]) {
        const classes = center?.querySelector(selector)?.classList;
        expect(classes).toContain("w-full");
        expect(classes).toContain("max-w-92");
      }

      const status = center?.querySelector(".holdem-status");
      expect(status?.classList).toContain("min-h-8.5");
      expect(status?.classList).toContain("text-sm");
      expect(status?.classList).toContain("leading-snug");
      const player = center?.nextElementSibling;
      expect(player?.classList).toContain("holdem-player");
      expect(player?.classList).toContain("w-full");
      expect(player?.classList).toContain("max-w-102");
      expect(player?.classList).toContain("justify-self-center");
      expect(player?.classList).toContain("empty:hidden");
      expect(player?.querySelectorAll(".holdem-hole .holdem-card")).toHaveLength(2);
    }
  });

  it("stacks the tracker and log rail below the main column on smaller screens", () => {
    const { ui, container } = mountTable();
    ui.render(opening, betting);

    expect(container.querySelector(".holdem-app")?.classList).toContain("max-w-352");
    expect(container.querySelector(".holdem-app")?.classList).toContain("max-sm:p-2");
    const stage = container.querySelector(".holdem-app > .holdem-stage");
    expect(stage?.classList).toContain("grid");
    expect(stage?.classList).toContain("grid-cols-[minmax(0,1fr)_18rem]");
    expect(stage?.classList).toContain("max-lg:grid-cols-1");
    expect(stage?.children).toHaveLength(3);
    const main = stage?.firstElementChild;
    expect(main?.classList).toContain("holdem-main");
    expect(main?.querySelector(":scope > .holdem-table + .holdem-action-dock")).not.toBeNull();
    const rail = main?.nextElementSibling;
    expect(rail?.matches("aside.holdem-rail")).toBe(true);
    expect(rail?.children).toHaveLength(3);
    const bar = rail?.firstElementChild;
    expect(bar?.matches('.holdem-mobile-rail-bar[role="region"]')).toBe(true);
    expect(bar?.classList).toContain("hidden");
    expect(bar?.classList).toContain("max-lg:grid");
    const tracker = bar?.nextElementSibling;
    expect(tracker?.matches("div.holdem-tracker-slot")).toBe(true);
    expect(tracker?.firstElementChild?.matches(".holdem-tracker")).toBe(true);
    expect(tracker?.getAttribute("data-testid")).toBe("holdem-tracker-slot");
    expect(tracker?.classList).toContain("empty:hidden");
    expect(tracker?.nextElementSibling?.matches(".holdem-log")).toBe(true);
    expect(
      rail?.querySelector(".holdem-log > .holdem-log-header + .holdem-history"),
    ).not.toBeNull();
    expect(
      rail?.querySelector(".holdem-log-header > .holdem-log-title + .holdem-log-count"),
    ).not.toBeNull();

    ui.render(finished, raising);
    expect(container.querySelector(".holdem-tracker-slot")).toBe(tracker);
  });

  it("overlays the main column and hides the action dock and rail in the lobby", () => {
    const { ui, container } = mountTable();
    ui.render(paired, betting, { isSoloControlsVisible: false });
    const stage = container.querySelector(".holdem-stage");
    const overlay = ui.getStageOverlaySlot();
    overlay.append(document.createElement("div"));
    expect(press("H")).toBe(false);
    expect(press("T")).toBe(false);
    expect(container.querySelector(".holdem-rail .holdem-tracker")).not.toBeNull();
    expect(container.querySelector(".holdem-hand-badge")).not.toBeNull();
    expect(stage?.lastElementChild).toBe(overlay);
    expect(overlay.classList).toContain("empty:hidden");
    expect(stage?.classList).toContain("has-[.holdem-overlay:not(:empty)]:grid-cols-1");
    expect(stage?.classList).toContain("has-[.holdem-overlay:not(:empty)]:*:relative");
    expect(stage?.classList).toContain("has-[.holdem-overlay:not(:empty)]:*:[grid-area:1/1]");

    for (const selector of [".holdem-action-dock", ".holdem-rail"]) {
      expect(stage?.querySelector(selector)?.classList).toContain(
        "group-has-[.holdem-overlay:not(:empty)]/app:hidden",
      );
    }
  });

  it("액션 도크의 최소 높이를 유지하고 줄바꿈에 따라 내부 스크롤 없이 늘린다", () => {
    const { container } = mountTable();
    const dock = container.querySelector(".holdem-action-dock");
    const controls = dock?.querySelector(".holdem-controls");
    expect(controls?.classList).toContain("min-h-[140px]");
    expect(controls?.classList).toContain("max-sm:min-h-[132px]");
    expect(controls?.className).not.toContain("max-h-");
    expect(dock?.classList).not.toContain("overflow-y-auto");
  });

  it("모바일에서만 액션 도크를 화면 하단에 고정한다", () => {
    const { container } = mountTable();
    const dock = container.querySelector(".holdem-main > .holdem-action-dock");

    for (const name of ["sticky", "bottom-0", "z-[5]", "shadow-modal"]) {
      expect(dock?.classList).toContain(`max-sm:${name}`);
      expect(dock?.classList).not.toContain(name);
    }
  });

  it("내 차례에는 액션 도크를 강조하고 상대 차례에는 대기 상태로 바꾸며 정산하면 해제한다", () => {
    const { ui, container } = mountTable();
    const dock = container.querySelector(".holdem-action-dock");
    const states = () => [
      dock?.classList.contains("holdem-action-dock--active"),
      dock?.classList.contains("holdem-action-dock--waiting"),
    ];
    expect(states()).toEqual([false, false]);

    ui.render(opening, betting);
    expect(states()).toEqual([true, false]);
    ui.render({ ...opening, actingSeatId: "B" }, betting);
    expect(states()).toEqual([false, true]);
    ui.render(facingBet, raising);
    expect(states()).toEqual([true, false]);
    ui.render(finished, raising);
    expect(states()).toEqual([false, false]);
    ui.render({ ...opening, viewerSeatId: null }, betting);
    expect(states()).toEqual([false, false]);
  });

  it("비네트를 테이블 밖의 루트에 두고 입력과 접근성 트리에서 제외한다", () => {
    const { container } = mountTable();
    const vignette = getVignette(container);
    expect(vignette.parentElement).toBe(container.querySelector(".holdem-app"));
    expect(vignette.closest(".holdem-table")).toBeNull();
    expect(vignette.getAttribute("aria-hidden")).toBe("true");
    expect(vignette.dataset.testid).toBe("holdem-viewport-vignette");

    for (const name of ["fixed", "inset-0", "z-10", "pointer-events-none"]) {
      expect(vignette.classList).toContain(name);
    }

    expectNoVignette(vignette);
  });

  it("같은 z-10의 설정 팝오버가 비네트 위에 오도록 비네트를 툴바 앞에 둔다", () => {
    const { container } = mountTable();
    const vignette = getVignette(container);
    const toolbar = container.querySelector(".holdem-toolbar");
    expect.assert(toolbar);
    expect(container.querySelector(".holdem-app")?.firstElementChild).toBe(vignette);
    expect(vignette.nextElementSibling).toBe(toolbar);
    expect(vignette.classList).toContain("z-10");
    expect(toolbar.querySelector(".holdem-settings-popover")?.classList).toContain("z-10");
  });

  it("내 차례가 시작될 때만 비네트 연출을 재생하고 상대 차례에는 지운다", () => {
    const { ui, container } = mountTable();
    const vignette = getVignette(container);
    ui.render(opening, betting);
    expect(vignette.dataset.vignette).toBe("turn");
    expect(vignette.classList).toContain("opacity-35");
    expect(vignette.className).toContain("motion-safe:animate-[holdem-vignette-turn_550ms_");

    ui.render(opening, betting, { statusMessage: "Reconnecting" });
    expect(vignette.dataset.vignette).toBe("turn");
    expect(vignette.className).not.toContain("animate-[");

    ui.render({ ...opening, actingSeatId: "B" }, betting);
    expectNoVignette(vignette);

    ui.render(opening, betting, { isTransitionEnabled: false });
    expect(vignette.dataset.vignette).toBe("turn");
    expect(vignette.className).not.toContain("animate-[");
  });

  it("상대의 올인 충격이 끝나면 내 차례 비네트로 돌아간다", () => {
    const { ui, container } = mountTable();
    const vignette = getVignette(container);
    const { initial, shoved } = createAllInViews("B");
    ui.render(initial, raising);
    expectNoVignette(vignette);

    ui.render(shoved, raising);
    expect(shoved.actingSeatId).toBe("B");
    expect(vignette.dataset.vignette).toBe("all-in");
    expect(vignette.className).toContain("motion-safe:animate-[holdem-vignette-allin_340ms_");

    vignette.dispatchEvent(new Event("animationend"));
    expect(vignette.dataset.vignette).toBe("turn");
    expect(vignette.classList).toContain("opacity-35");
    expect(vignette.className).not.toContain("animate-[");
  });

  it.each([
    { matchWinnerId: null, state: "win", animation: "holdem-vignette-win_700ms_" },
    { matchWinnerId: "B", state: "match-win", animation: "holdem-vignette-match-win_900ms_" },
  ])(
    "$state 비네트를 정산 시점에 맞춰 재생하고 같은 정산을 다시 받아도 유지한다",
    ({ matchWinnerId, state, animation }) => {
      const { ui, container } = mountTable();
      const vignette = getVignette(container);
      const { shoved, showdown: result } = createAllInViews("B");
      const showdown = { ...result, matchWinnerId };
      ui.render(shoved, raising);
      ui.render(showdown, raising);
      expectSettlementDelay(container, "2300ms");

      for (let count = 0; count < 2; count++) {
        expect(vignette.dataset.vignette).toBe(state);
        expect(vignette.className).toContain(`motion-safe:animate-[${animation}`);
        expect(vignette.className).toContain("var(--settle-delay,0ms)");
        expect(vignette.style.getPropertyValue("--settle-delay")).toBe("2300ms");
        ui.render(showdown, raising);
      }

      vignette.dispatchEvent(new Event("animationend"));
      expect(vignette.dataset.vignette).toBe(state);

      ui.setHintEnabled(false);
      expect(vignette.dataset.vignette).toBe(state);
      expect(vignette.classList).not.toContain("opacity-0");
      expect(vignette.className).not.toContain("animate-[");
      expect(vignette.style.getPropertyValue("--settle-delay")).toBe("");
    },
  );

  it.each([
    { change: "힌트 끄기", update: (ui: HoldemTableUi) => ui.setHintEnabled(false) },
    { change: "언어 전환", update: (ui: HoldemTableUi) => ui.setLocale("ko") },
  ])(
    "$change 후 규칙 모달을 여닫아도 취소한 정산 지연을 다시 적용하지 않는다",
    async ({ update }) => {
      const { ui, container, button } = mountTableWithFakeTimers();
      const vignette = getVignette(container);
      const { shoved, showdown } = createAllInViews("B");
      ui.render(shoved, raising);
      ui.render({ ...showdown, matchWinnerId: null }, raising);
      expect(vignette.style.getPropertyValue("--settle-delay")).toBe("2300ms");

      vi.advanceTimersByTime(500);
      update(ui);

      expectStaticWinVignette(vignette);

      button("rules-toggle").click();
      expectNoVignette(vignette);
      button("rules-close").click();
      await vi.advanceTimersByTimeAsync(0);

      expectStaticWinVignette(vignette);
    },
  );

  it("정산 지연 중 테이블을 닫으면 연출 종료나 취소 후에도 비네트를 복원하지 않는다", () => {
    const { ui, container } = mountTableWithFakeTimers();
    const vignette = getVignette(container);
    const { shoved, showdown } = createAllInViews("B");
    ui.render(shoved, raising);
    ui.render({ ...showdown, matchWinnerId: null }, raising);
    expect(vignette.dataset.vignette).toBe("win");
    expect(vignette.style.getPropertyValue("--settle-delay")).toBe("2300ms");

    vi.advanceTimersByTime(500);
    ui.dispose();
    expect(vignette.isConnected).toBe(false);
    expectNoVignette(vignette);

    vi.advanceTimersByTime(1800);
    for (const eventType of ["animationend", "animationcancel"]) {
      vignette.dispatchEvent(new Event(eventType));
      expectNoVignette(vignette);
    }
  });

  it("규칙 모달을 닫으면 승리 비네트의 남은 지연을 유지하고 정산 후에는 정지 상태로 복원한다", async () => {
    const { ui, container, button } = mountTableWithFakeTimers();
    const vignette = getVignette(container);
    const { shoved, showdown } = createAllInViews("B");
    ui.render(shoved, raising);
    ui.render({ ...showdown, matchWinnerId: null }, raising);
    expect(vignette.style.getPropertyValue("--settle-delay")).toBe("2300ms");

    vi.advanceTimersByTime(500);
    button("rules-toggle").click();
    expectNoVignette(vignette);
    button("rules-close").click();
    await vi.advanceTimersByTimeAsync(0);
    expect(vignette.dataset.vignette).toBe("win");
    expect(vignette.style.getPropertyValue("--settle-delay")).toBe("1800ms");
    expect(vignette.className).toContain("motion-safe:animate-[holdem-vignette-win_");
    expect(vignette.style.transition).toBe("none");

    button("rules-toggle").click();
    await vi.advanceTimersByTimeAsync(1800);
    expectNoVignette(vignette);
    button("rules-close").click();
    await vi.advanceTimersByTimeAsync(0);
    expectStaticWinVignette(vignette);
  });

  it("대기실에서 시작한 쇼다운의 패배 비네트는 정산 전까지 복원하고 이후에는 생략한다", async () => {
    const { ui, container } = mountTableWithFakeTimers();
    const vignette = getVignette(container);
    const overlay = ui.getStageOverlaySlot();
    const { shoved, showdown } = createAllInViews("A");
    ui.render(shoved, raising);
    overlay.append(document.createElement("div"));
    ui.render(showdown, raising);
    await vi.advanceTimersByTimeAsync(800);
    expectNoVignette(vignette);

    overlay.replaceChildren();
    await vi.advanceTimersByTimeAsync(0);
    expect(vignette.dataset.vignette).toBe("loss");
    expect(vignette.style.getPropertyValue("--settle-delay")).toBe("1500ms");
    expect(vignette.className).toContain("motion-safe:animate-[holdem-vignette-loss_");

    overlay.append(document.createElement("div"));
    await vi.advanceTimersByTimeAsync(1500);
    overlay.replaceChildren();
    await vi.advanceTimersByTimeAsync(0);
    expectNoVignette(vignette);
  });

  it("같은 정산에서 매치 우승자가 되면 카드 공개를 유지하고 비네트만 갱신한다", () => {
    const { ui, container } = mountTableWithFakeTimers();
    const vignette = getVignette(container);
    const { shoved, showdown } = createAllInViews("B");
    ui.render(shoved, raising);
    ui.render({ ...showdown, matchWinnerId: null }, raising);
    const reveal = container.querySelector(".holdem-opponents .holdem-card--reveal");
    expect.assert(reveal);
    expect(vignette.dataset.vignette).toBe("win");

    vi.advanceTimersByTime(1000);
    ui.render({ ...showdown, matchWinnerId: "B" }, raising);
    expect(container.querySelector(".holdem-opponents .holdem-card--reveal")).toBe(reveal);
    expect(vignette.dataset.vignette).toBe("match-win");
    expect(vignette.classList).toContain("opacity-45");
    expect(vignette.className).toContain("motion-safe:animate-[holdem-vignette-match-win_");
    expect(vignette.style.getPropertyValue("--settle-delay")).toBe("1300ms");
  });

  it.each([
    { outcome: "탈락", stack: 0 },
    { outcome: "패배", stack: 100 },
  ])("$outcome 비네트는 정산 시점에 한 번만 재생하고 지운다", ({ stack }) => {
    const { ui, container } = mountTable();
    const vignette = getVignette(container);
    const { shoved, showdown: result } = createAllInViews("A");
    const showdown = {
      ...result,
      matchWinnerId: null,
      seats: result.seats.map((seat) => (seat.id === "A" ? { ...seat, stack } : seat)),
    };
    ui.render(shoved, raising);
    ui.render(showdown, raising);
    expect(vignette.dataset.vignette).toBe("loss");
    expect(vignette.classList).toContain("opacity-0");
    expect(vignette.className).toContain("motion-safe:animate-[holdem-vignette-loss_380ms_");
    expect(vignette.style.getPropertyValue("--settle-delay")).toBe("2300ms");

    vignette.dispatchEvent(new Event("animationend"));
    expectNoVignette(vignette);
    ui.render(showdown, raising);
    expectNoVignette(vignette);
    ui.render(showdown, raising, { isTransitionEnabled: false });
    expectNoVignette(vignette);
  });

  it.each([
    { outcome: "폴드", viewerSeatId: "A" },
    { outcome: "관전", viewerSeatId: null },
  ])("$outcome 상태로 정산하면 비네트를 표시하지 않는다", ({ viewerSeatId }) => {
    const { ui, container } = mountTable();
    ui.render(opening, betting);
    expect(getVignette(container).dataset.vignette).toBe("turn");

    ui.render({ ...finished, viewerSeatId }, raising);
    expectNoVignette(getVignette(container));
  });

  it("모션을 줄이면 올인과 패배 충격을 생략하고 내 차례와 승리는 정지 상태로 표시한다", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
    }));
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    const winner = mountTable();
    const winning = getVignette(winner.container);
    const won = createAllInViews("B");
    winner.ui.render(won.initial, raising);
    winner.ui.render(won.shoved, raising);
    expect(winning.dataset.vignette).toBe("turn");
    winner.ui.render(won.showdown, raising);
    expect(winning.dataset.vignette).toBe("match-win");
    expect(winning.classList).toContain("opacity-45");
    expect(winning.style.getPropertyValue("--settle-delay")).toBe("");

    const loser = mountTable();
    const lost = createAllInViews("A");
    loser.ui.render(lost.shoved, raising);
    loser.ui.render(lost.showdown, raising);
    expectNoVignette(getVignette(loser.container));
  });

  it("규칙 모달이나 대기실이 열리면 비네트를 지우고 닫으면 현재 차례만 다시 표시한다", async () => {
    const { ui, container, button } = mountTable();
    const vignette = getVignette(container);
    const overlay = ui.getStageOverlaySlot();
    const covers = [
      {
        open: () => button("rules-toggle").click(),
        close: () => button("rules-close").click(),
      },
      {
        open: () => overlay.append(document.createElement("div")),
        close: () => overlay.replaceChildren(),
      },
    ];

    for (const { open, close } of covers) {
      ui.render(opening, betting, { isNewHandForced: true });
      expect(vignette.dataset.vignette).toBe("turn");
      open();
      await vi.waitFor(() => expectNoVignette(vignette));
      ui.render(facingBet, raising, { isNewHandForced: true });
      expectNoVignette(vignette);

      close();
      await vi.waitFor(() => expect(vignette.dataset.vignette).toBe("turn"));
      expect(vignette.className).not.toContain("animate-[");
    }
  });

  it("테이블을 닫으면 재생 중인 비네트를 정리한다", () => {
    const { ui, container } = mountTable();
    const vignette = getVignette(container);
    ui.render(opening, betting);
    expect(vignette.dataset.vignette).toBe("turn");

    ui.dispose();
    expectNoVignette(vignette);
    vignette.dispatchEvent(new Event("animationend"));
    expectNoVignette(vignette);
  });

  it("테이블을 닫으면 모바일 레일이 클릭과 Escape에 반응하지 않는다", () => {
    const { ui, button } = mountTable();
    const tracker = button("mobile-tracker-toggle");
    const log = button("mobile-log-toggle");
    log.click();
    expect(log.getAttribute("aria-expanded")).toBe("true");

    ui.dispose();
    log.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(log.getAttribute("aria-expanded")).toBe("true");
    tracker.click();
    expect(tracker.getAttribute("aria-expanded")).toBe("false");
    expect(log.getAttribute("aria-expanded")).toBe("true");
  });

  it("모바일 레일의 패널을 하나씩 펼치고 같은 버튼을 다시 누르면 접는다", () => {
    const { ui, container, button } = mountTable();
    ui.render(opening, betting);
    const panels = [
      [button("mobile-tracker-toggle"), container.querySelector(".holdem-tracker-slot")],
      [button("mobile-log-toggle"), container.querySelector(".holdem-log")],
    ] as const;
    const expanded = () =>
      panels.map(([toggle, panel]) => {
        expect(toggle.getAttribute("aria-expanded")).toBe(panel?.getAttribute("data-mobile-open"));

        return toggle.getAttribute("aria-expanded");
      });

    for (const [toggle, panel] of panels) {
      expect(panel?.id).toBeTruthy();
      expect(toggle.getAttribute("aria-controls")).toBe(panel?.id);
      expect(panel?.classList).toContain("max-lg:data-[mobile-open=false]:hidden");
      expect(panel?.classList).not.toContain("hidden");
    }

    const [[tracker], [log]] = panels;
    expect(expanded()).toEqual(["false", "false"]);
    tracker.click();
    expect(expanded()).toEqual(["true", "false"]);
    log.click();
    expect(expanded()).toEqual(["false", "true"]);
    ui.render(facingBet, raising);
    expect(expanded()).toEqual(["false", "true"]);
    log.click();
    expect(expanded()).toEqual(["false", "false"]);
  });

  it("두 테이블을 함께 마운트해도 모바일 버튼을 각 테이블의 고유한 패널에 연결한다", () => {
    const ids = [mountTable(), mountTable()].flatMap(({ container, button }) => {
      const tracker = container.querySelector(".holdem-tracker-slot");
      const log = container.querySelector(".holdem-log");
      expect.assert(tracker);
      expect.assert(log);
      expect(button("mobile-tracker-toggle").getAttribute("aria-controls")).toBe(tracker.id);
      expect(button("mobile-log-toggle").getAttribute("aria-controls")).toBe(log.id);

      return [tracker.id, log.id];
    });

    expect(ids).not.toContain("");
    expect(new Set(ids).size).toBe(4);
  });

  it("모바일 버튼에 아웃과 현재 패, 기록 수를 요약하고 언어를 바꾸면 번역한다", () => {
    const { ui, container, button } = mountTable();
    const texts = () => [
      button("mobile-tracker-toggle").textContent,
      button("mobile-log-toggle").textContent,
    ];
    expect(texts()).toEqual(["Tracker", "Log (0)"]);

    ui.render({ ...opening, street: "preflop", communityCards: [], log: [] }, betting);
    expect(texts()).toEqual(["Tracker · 6 outs 32%", "Log (0)"]);

    ui.render(opening, betting);
    expect(texts()).toEqual(["Tracker · 6 outs 24%", "Log (1)"]);
    const bar = container.querySelector(".holdem-mobile-rail-bar");
    expect(bar?.getAttribute("aria-label")).toBe("Table tools");
    ui.setLocale("ko");
    expect(texts()).toEqual(["트래커 · 6 아웃 24%", "기록 (1)"]);
    expect(bar?.getAttribute("aria-label")).toBe("보조 정보");
    ui.setLocale("en");

    ui.render(
      {
        ...paired,
        street: "river",
        communityCards: [
          ...paired.communityCards,
          { rank: 2, suit: "diamonds" },
          { rank: 7, suit: "clubs" },
        ],
      },
      betting,
    );
    expect(texts()).toEqual(["Tracker · One Pair · A", "Log (1)"]);

    ui.render(finished, raising);
    expect(texts()).toEqual(["Tracker", "Log (1)"]);
  });

  it("레일에서 Escape를 누르면 용어 설명을 먼저 닫고 다음 입력에 패널을 접는다", () => {
    const { ui, container, button } = mountTable();
    ui.render(opening, betting);
    const toggle = button("mobile-tracker-toggle");
    const escape = (target: Element) =>
      target.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      );
    toggle.click();
    const term = container.querySelector<HTMLButtonElement>(".holdem-tracker-category");
    const tooltip = container.querySelector<HTMLElement>(".holdem-term-tooltip");
    expect.assert(term);
    expect.assert(tooltip);
    term.focus();
    expect(tooltip.hidden).toBe(false);

    expect(escape(term)).toBe(false);
    expect(tooltip.hidden).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(term);

    expect(escape(term)).toBe(false);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle);
    expect(escape(toggle)).toBe(true);

    const log = button("mobile-log-toggle");
    log.click();
    toggle.focus();
    expect(escape(toggle)).toBe(false);
    expect(log.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(log);
  });

  it("트래커 표시 설정과 모바일 패널의 펼침 상태를 따로 유지한다", () => {
    const { ui, button, onTrackerChange } = mountTable();
    ui.render(opening, betting);
    const tracker = button("mobile-tracker-toggle");
    const log = button("mobile-log-toggle");

    tracker.click();
    tracker.click();
    expect(button("tracker-toggle").getAttribute("aria-pressed")).toBe("true");
    expect(onTrackerChange).not.toHaveBeenCalled();

    tracker.click();
    expect(press("t")).toBe(true);
    expect(tracker.hidden).toBe(true);
    expect(tracker.textContent).toBe("Tracker");
    expect(tracker.getAttribute("aria-expanded")).toBe("false");
    ui.setTrackerVisible(true);
    expect(tracker.hidden).toBe(false);
    expect(tracker.textContent).toBe("Tracker · 6 outs 24%");
    expect(tracker.getAttribute("aria-expanded")).toBe("false");

    log.click();
    ui.setTrackerVisible(false);
    expect(tracker.hidden).toBe(true);
    expect(log.getAttribute("aria-expanded")).toBe("true");
  });

  it("reserves the same controls slot across turns and hides it for an empty player", () => {
    const { ui, container } = mountTable();
    const dock = container.querySelector(".holdem-action-dock");
    const controls = dock?.querySelector(":scope > .holdem-controls");

    for (const [view, legal, selector] of [
      [opening, betting, ".holdem-controls .holdem-sizing"],
      [{ ...opening, actingSeatId: "B" }, betting, ".holdem-controls .holdem-dock-status"],
      [
        facingBet,
        { ...raising, canRaise: false, canAllIn: false },
        ".holdem-controls .holdem-action-call",
      ],
      [finished, raising, ".holdem-controls .holdem-next-hand"],
      [{ ...finished, matchWinnerId: "B" }, raising, ".holdem-controls .holdem-match-over"],
    ] satisfies [SeatTableView, LegalActions, string][]) {
      ui.render(view, legal);
      expect(container.querySelector(".holdem-player:not(:empty)")).not.toBeNull();
      expect(container.querySelector(".holdem-action-dock > .holdem-controls")).toBe(controls);
      expect(dock?.querySelector(selector)).not.toBeNull();
      expect(controls?.classList).toContain("grid");
      expect(controls?.classList).toContain("grid-cols-1");
      expect(controls?.classList).toContain("content-center");
      expect(controls?.classList).not.toContain("max-sm:empty:hidden");
      expect(controls?.classList).not.toContain("empty:hidden");
    }

    ui.render({ ...opening, viewerSeatId: null }, betting);
    expect(container.querySelector(".holdem-player:empty")).not.toBeNull();
    expect(container.querySelector(".holdem-action-dock > .holdem-controls:empty")).toBe(controls);
    expect(dock?.classList).toContain(
      "group-has-[.holdem-player:empty]/app:has-[.holdem-controls:empty]:hidden",
    );

    ui.render({ ...finished, viewerSeatId: null }, raising);
    expect(container.querySelector(".holdem-player:empty")).not.toBeNull();
    expect(controls?.matches(":empty")).toBe(true);
    expect(press("n")).toBe(false);
  });

  it.each([
    { viewerSeatId: "B", summary: "You won the match! (12 hands)", color: "text-positive" },
    { viewerSeatId: "A", summary: "Bob wins (12 hands)", color: "text-ink" },
  ])(
    "offers a solo replay for viewer $viewerSeatId after the match",
    ({ viewerSeatId, summary, color }) => {
      const sound = createSoundPlayer();
      const onRematch = vi.fn<() => void>();
      const { ui, container, button, onNewMatch, onNextHand } = mountTable(sound, { onRematch });
      ui.render({ ...finished, viewerSeatId, matchWinnerId: "B", handNumber: 12 }, raising);

      const message = container.querySelector(
        '.holdem-match-over [data-testid="holdem-match-summary"]',
      );
      expect(message?.textContent).toBe(summary);
      expect(message?.classList).toContain(color);
      expect(button("rematch").textContent).toBe("Play Again");
      expect(container.querySelector(".holdem-next-hand, .holdem-match-lobby")).toBeNull();
      button("rematch").click();
      expect(onRematch).toHaveBeenCalledOnce();
      expect(press("n")).toBe(true);
      expect(press("Enter")).toBe(true);
      expect(onRematch).toHaveBeenCalledTimes(3);
      expect(sound.playUiClick).toHaveBeenCalledTimes(3);
      expect(onNewMatch).not.toHaveBeenCalled();
      expect(onNextHand).not.toHaveBeenCalled();
    },
  );

  it("falls back to a new match and honors changes to replay permissions and labels", () => {
    const { ui, container, button, onNewMatch } = mountTable();
    const view = { ...finished, matchWinnerId: "B" };
    ui.render(view, raising);
    button("rematch").click();
    expect(press("n")).toBe(true);
    expect(press("Enter")).toBe(true);
    expect(onNewMatch).toHaveBeenCalledTimes(3);

    ui.render(view, raising, { isTransitionEnabled: false, isSoloControlsVisible: false });
    expect(button("rematch").textContent).toBe("Rematch");
    ui.render(view, raising, {
      isTransitionEnabled: false,
      isSoloControlsVisible: false,
      canStartNewMatch: false,
    });
    expect(container.querySelector(".holdem-controls button")).toBeNull();
    expect(press("Enter")).toBe(false);
  });

  it("3인 매치 종료 후 한 명이 퇴장해도 방장의 로비 복귀 포커스를 유지하고 Enter로 재경기하지 않는다", () => {
    const onRematch = vi.fn<() => void>();
    const { ui, button } = mountTable(undefined, {
      onRematch,
      onReturnToLobby: vi.fn<() => void>(),
    });
    const view = { ...finished, matchWinnerId: "B" };
    const guest = { ...opponent, id: "C", name: "Carol", stack: 0, isSittingOut: true };
    const options = { isSoloControlsVisible: false, canRematch: true, canReturnToLobby: true };
    ui.render({ ...view, seats: [...view.seats, guest] }, raising, options);
    const lobby = button("match-lobby");
    lobby.focus();

    ui.render(view, raising, options);

    expect(button("match-lobby")).not.toBe(lobby);
    expect(press("Enter")).toBe(false);
    expect(onRematch).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button("match-lobby"));
  });

  it("offers host rematch and lobby actions, then retires both for a waiting guest", () => {
    const onRematch = vi.fn<() => void>();
    const onReturnToLobby = vi.fn<() => void>();
    const { ui, container, button, onNewMatch } = mountTable(undefined, {
      onRematch,
      onReturnToLobby,
    });
    const view = { ...finished, matchWinnerId: "B" };
    const options = {
      isSoloControlsVisible: false,
      canStartNewMatch: false,
      isTransitionEnabled: false,
    };
    ui.render(view, raising, { ...options, canRematch: true, canReturnToLobby: true });
    const rematch = button("rematch");
    const lobby = button("match-lobby");
    expect(rematch.textContent).toBe("Rematch");
    expect(lobby.textContent).toBe("Lobby");
    rematch.click();
    lobby.click();
    expect(onRematch).toHaveBeenCalledOnce();
    expect(onReturnToLobby).toHaveBeenCalledOnce();
    expect(onNewMatch).not.toHaveBeenCalled();

    ui.render(view, raising, { ...options, canRematch: true });
    expect(container.querySelector(".holdem-match-lobby")).toBeNull();
    expect(button("rematch").textContent).toBe("Rematch");
    ui.render(view, raising, { ...options, canRematch: false });
    expect(container.querySelector(".holdem-controls button")).toBeNull();
    const status = () =>
      container.querySelector('.holdem-match-over [data-testid="holdem-dock-status"]');
    expect(status()?.textContent).toBe("Waiting for host to start a rematch or return to lobby...");
    expect(press("n")).toBe(false);
    expect(press("Enter")).toBe(false);
    rematch.click();
    lobby.click();
    expect(onRematch).toHaveBeenCalledOnce();
    expect(onReturnToLobby).toHaveBeenCalledOnce();

    ui.render(view, raising, { ...options, canRematch: false, waitingMessage: "Host deciding..." });
    expect(status()?.textContent).toBe("Host deciding...");
  });

  it("shows each showdown winner's category and share of a split pot", () => {
    const { ui, container, button } = mountTable();
    const match = createMatch([viewer, opponent], undefined, () => 0);
    const shoved = applyAction(match, { type: "all-in" });
    const split = applyAction(shoved, { type: "call" });
    ui.render(projectTableView(split, "A"), raising);

    expect(container.querySelector(".holdem-hand-summary")?.textContent).toBe(
      "Alice (Straight Flush) +940, Bob (Straight Flush) +940",
    );
    expect(button("next-hand").classList).toContain("w-full");
    expect(container.querySelector(".holdem-rematch")).toBeNull();
  });

  it("lets an eliminated solo player restart at settlement or while watching the next hand", () => {
    const { ui, container, button, onNewMatch, onNextHand } = mountTable();
    const rng = () => 0.5;
    const match = createMatch(
      [
        viewer,
        { ...opponent, kind: "bot" },
        { ...opponent, kind: "bot", id: "C", name: "Carol" },
        { ...opponent, kind: "bot", id: "D", name: "Dan" },
      ],
      undefined,
      rng,
    );
    const shoved = applyAction(applyAction(match, { type: "fold" }), { type: "all-in" });
    const settled = applyAction(applyAction(shoved, { type: "call" }), { type: "fold" });
    ui.render(projectTableView(settled, "A"), raising);
    expect(container.querySelector(".holdem-settled-dock .holdem-hand-summary")?.textContent).toBe(
      "You are out of chips. Bob (Flush) +1900",
    );
    expect(button("rematch").textContent).toBe("Play Again");
    expect(button("rematch").classList).toContain("bg-ink");
    expect(button("next-hand").classList).toContain("bg-elevated");
    button("rematch").click();
    expect(onNewMatch).toHaveBeenCalledOnce();
    button("next-hand").click();
    expect(press("n")).toBe(true);
    expect(press("Enter")).toBe(true);
    expect(onNextHand).toHaveBeenCalledTimes(3);

    const watching = projectTableView(startNextHand(settled, rng), "A");
    ui.render(watching, betting);
    const status = container.querySelector(".holdem-dock-status");
    expect(status?.textContent).toContain("You are out of chips. (Spectating - Bob)");
    expect(status?.querySelector(".holdem-rematch")).toBe(button("rematch"));
    expect(button("rematch").classList).toContain("bg-ink");
    expect(button("rematch").classList).toContain("text-canvas");
    button("rematch").click();
    expect(onNewMatch).toHaveBeenCalledTimes(2);
    expect(press("n")).toBe(false);
    expect(press("Enter")).toBe(false);

    ui.render(watching, betting, { canStartNewMatch: false });
    expect(container.querySelector(".holdem-rematch")).toBeNull();
    ui.render(watching, betting, { isSoloControlsVisible: false });
    expect(container.querySelector(".holdem-rematch")).toBeNull();
    expect(container.querySelector(".holdem-dock-status")?.textContent).toBe(
      "You are out of chips. (Spectating - Bob)",
    );
  });

  it("distinguishes waiting, folding and an active all-in from elimination", () => {
    const { ui, container } = mountTable();
    const waiting = { ...opening, actingSeatId: "B" };
    const status = () =>
      container.querySelector(".holdem-controls .holdem-dock-status")?.textContent;
    ui.render(waiting, betting);
    expect(status()).toBe("Waiting for: Bob");
    ui.render({ ...waiting, seats: [{ ...viewer, stack: 0, isAllIn: true }, opponent] }, betting);
    expect(status()).toBe("Waiting for: Bob");
    expect(container.querySelector(".holdem-rematch")).toBeNull();
    ui.render({ ...waiting, seats: [{ ...viewer, hasFolded: true }, opponent] }, betting);
    expect(status()).toBe("Folded this hand - watching the rest of the hand. (Waiting for: Bob)");
    ui.render({ ...waiting, actingSeatId: null }, betting, { waitingMessage: "Reconnecting..." });
    expect(status()).toBe("Reconnecting...");
  });

  it("updates the hand log count before and after rendering when the locale changes", () => {
    const { ui, container } = mountTable();
    const count = () => container.querySelector(".holdem-log-count")?.textContent;
    expect(count()).toBe("0");
    ui.setLocale("ko");
    expect(count()).toBe("0건");

    ui.render({ ...opening, log: Array.from({ length: 3 }, () => opening.log[0]) }, betting);
    expect(count()).toBe("3건");
    ui.setLocale("en");
    expect(count()).toBe("3");
  });

  it.each([0, 1, 5, 12])("scales the scrollable history with %i decisions", (count) => {
    const { ui, container } = mountTable();
    const log = Array.from({ length: count }, () => ({
      ...opening.log[0],
      actorName: "A player with a very long name",
    }));
    ui.render({ ...opening, log }, betting);

    const title = container.querySelector(".holdem-log-title");
    expect(title?.classList).toContain("block");
    expect(title?.classList).toContain("text-sm");
    expect(title?.classList).toContain("leading-snug");
    const rail = container.querySelector(".holdem-rail");
    expect(rail?.classList).toContain("lg:h-0");
    expect(rail?.classList).toContain("lg:min-h-full");
    const history = container.querySelector(".holdem-history");
    expect(container.querySelector(".holdem-log")?.classList).toContain("lg:flex-1");
    expect(history?.classList).toContain("min-h-25");
    expect(history?.classList).toContain("max-h-56");
    expect(history?.classList).toContain("lg:min-h-0");
    expect(history?.classList).toContain("lg:flex-1");
    expect(history?.classList).toContain("lg:max-h-none");
    expect(history?.classList).toContain("content-start");
    expect(history?.classList).toContain("divide-y");
    expect(history?.classList).toContain("divide-line/60");
    expect(history?.classList).toContain("overflow-y-auto");
    expect(history?.classList).toContain("pr-0.5");
    expect(history?.classList).toContain("text-xs/[1.4]");
    const entries = container.querySelectorAll(".holdem-history .holdem-entry");
    expect(entries).toHaveLength(count);
    const placeholders = history?.querySelectorAll(".holdem-empty-log.truncate");
    expect(placeholders).toHaveLength(count === 0 ? 1 : 0);

    for (const entry of entries) {
      expect(entry.classList).toContain("grid-cols-[4.5rem_minmax(0,1fr)_auto]");
      expect(entry.classList).toContain("whitespace-nowrap");
      const street = entry.querySelector<HTMLElement>(".holdem-log-street");
      expect(street?.classList).toContain("truncate");
      expect(street?.dataset.term).toBe("street:flop");
      expect(street?.dataset.termMode).toBe("hover");
      expect(entry.querySelector(".holdem-name")?.classList).toContain("truncate");
      expect(entry.querySelector(".holdem-decision")?.classList).toContain("shrink-0");
    }
  });

  it("retains only the twelve most recent decisions in newest-first order", () => {
    const { ui, container } = mountTable();
    const log = Array.from({ length: 13 }, (_, index) => ({
      ...opening.log[0],
      actorName: String(index + 1),
    }));
    ui.render({ ...opening, log }, betting);
    expect(container.querySelector(".holdem-log-count")?.textContent).toBe("13");
    const names = container.querySelectorAll(".holdem-history .holdem-name");
    expect(Array.from(names, (name) => Number(name.textContent))).toEqual([
      13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2,
    ]);
  });

  it("lists the main pot and two side pots and hides solo controls on request", () => {
    const { ui, container, button } = mountTable();
    ui.render(
      {
        ...opening,
        seats: [
          viewer,
          opponent,
          { ...opponent, id: "C", name: "Carol", stack: 0, totalBet: 40, isAllIn: true },
          { ...opponent, id: "D", name: "Dan", stack: 0, totalBet: 20, isAllIn: true },
        ],
        pot: 180,
        sidePots: [
          { amount: 80, eligibleSeatIds: ["A", "B", "C", "D"] },
          { amount: 60, eligibleSeatIds: ["A", "B", "C"] },
          { amount: 40, eligibleSeatIds: ["A", "B"] },
        ],
      },
      betting,
      { isSoloControlsVisible: false },
    );

    const pots = container.querySelector(".holdem-pots");
    expect(pots?.classList).toContain("h-6");
    expect(pots?.classList).toContain("w-full");
    expect(pots?.classList).toContain("flex-nowrap");
    expect(pots?.classList).toContain("overflow-x-auto");
    const shares = container.querySelectorAll<HTMLButtonElement>(
      '.holdem-pots button.holdem-pot-share[type="button"]',
    );
    expect(Array.from(shares, (share) => share.dataset.term)).toEqual([
      "table:main-pot",
      "table:side-pot",
      "table:side-pot",
    ]);
    expect(Array.from(shares, (share) => share.textContent)).toEqual([
      "Main pot 80",
      "Side pot 1 60",
      "Side pot 2 40",
    ]);

    for (const [index, share] of shares.entries()) {
      expect(share.dataset.focusKey).toBe(`pot-share:${index}`);
      expect(share.getAttribute("aria-expanded")).toBe("false");
      expect(share.classList).toContain("focus-visible:outline-offset-[-2px]");
      expect(share.classList).toContain("shrink-0");
      expect(share.classList).toContain("whitespace-nowrap");
      expect(share.classList).toContain("text-xs/[1.4]");
    }

    const picker = container.querySelector<HTMLElement>(".holdem-seat-count");
    expect(picker?.hidden).toBe(true);
    expect(picker?.textContent).toBe("2P4P6P");
    expect(button("new-match").hidden).toBe(true);

    shares.item(2).focus();
    ui.setHintEnabled(false);
    const secondSidePot = container.querySelector<HTMLButtonElement>(
      '[data-focus-key="pot-share:2"]',
    );
    expect.assert(secondSidePot);
    expect(document.activeElement).toBe(secondSidePot);

    const tooltip = container.querySelector<HTMLElement>(".holdem-term-tooltip");
    secondSidePot.click();
    expect(secondSidePot.getAttribute("aria-expanded")).toBe("true");
    expect(tooltip?.hidden).toBe(false);
    ui.render(opening, betting);
    expect(tooltip?.hidden).toBe(true);
    expect(picker?.hidden).toBe(false);
    expect(button("new-match").hidden).toBe(false);
    expect(container.querySelector(".holdem-pot-share")).toBeNull();
    const emptyPots = container.querySelector(".holdem-pots:empty");
    expect(emptyPots?.classList).toContain("h-6");
    expect(emptyPots?.classList).toContain("w-full");
    expect(emptyPots?.classList).not.toContain("empty:hidden");
  });

  it("distinguishes omitted and explicit solo visibility when reusing settled controls", () => {
    const { ui, button } = mountTable();
    ui.render(finished, raising);
    const original = button("next-hand");
    ui.render(finished, raising, { isSoloControlsVisible: true });
    const updated = button("next-hand");
    expect(updated).not.toBe(original);
    expect(button("new-match").hidden).toBe(false);

    ui.render(finished, raising, { isSoloControlsVisible: true });
    expect(button("next-hand")).toBe(updated);
  });

  it("withdraws the next hand button and shortcuts when advancement is blocked", () => {
    const { ui, container, button, onNextHand } = mountTable();
    ui.render(finished, raising);
    const next = button("next-hand");
    expect(next.textContent).toBe("Next Hand");
    expect(container.querySelector('[data-testid="holdem-hand-summary"]')?.textContent).toBe(
      "Bob - Won uncontested (+160)",
    );
    expect(container.querySelector(".holdem-status")?.textContent).toBe("Winner - Bob");
    expect(container.querySelector(".holdem-pot")?.classList).toContain("before:text-caution");
    expect(container.querySelector(".holdem-pot")?.textContent).toBe("Pot 160");

    const guest = { canAdvanceHand: false, isSoloControlsVisible: false };
    ui.render(finished, raising, guest);
    expect(container.querySelector(".holdem-settled-dock .holdem-dock-status")?.textContent).toBe(
      "Waiting for host to deal next hand...",
    );
    ui.render(finished, raising, {
      ...guest,
      isTransitionEnabled: false,
      waitingMessage: "Dealing...",
    });
    expect(container.querySelector(".holdem-dock-status")?.textContent).toBe("Dealing...");
    expect(container.querySelector(".holdem-next-hand")).toBeNull();
    next.click();
    expect(press("Enter")).toBe(false);
    expect(onNextHand).not.toHaveBeenCalled();
  });

  it("sends fold, call and all-in once per click and retires old controls", () => {
    const { ui, button, onAction } = mountTable();
    ui.render(facingBet, raising);
    const call = button("action-call");
    expect(call.textContent).toBe("Call 40");

    button("action-fold").click();
    call.click();
    button("action-allin").click();
    ui.render(opening, betting);
    call.click();
    button("action-check").click();

    expect(onAction.mock.calls).toEqual([
      [{ type: "fold" }],
      [{ type: "call" }],
      [{ type: "all-in" }],
      [{ type: "check" }],
    ]);
  });

  it("P2P 경고가 나타났다 사라져도 같은 차례의 베팅 입력과 포커스를 유지한다", () => {
    const { ui, container, button, onAction } = mountTable();
    const options = { isSoloControlsVisible: false, canStartNewMatch: false };
    ui.render(facingBet, raising, options);
    const slider = container.querySelector("input");
    expect.assert(slider);
    slider.value = "280";
    slider.dispatchEvent(new Event("input"));
    slider.focus();
    const raise = button("action-bet");
    for (const statusMessage of ["Reconnecting", null]) {
      ui.render(structuredClone(facingBet), { ...raising }, { ...options, statusMessage });
      expect(container.querySelector("input")).toBe(slider);
      expect(document.activeElement).toBe(slider);
      expect(slider.value).toBe("280");
      expect(button("action-bet")).toBe(raise);
      const status = container.querySelector('[role="status"]');
      expect(status?.textContent).toBe(statusMessage ?? "Your turn");
      expect(status?.classList.contains("holdem-status--routine")).toBe(statusMessage === null);
      expect(container.querySelector(".holdem-table--your-turn")).not.toBeNull();
    }
    raise.click();
    expect(onAction.mock.calls).toEqual([[{ type: "raise", amount: 280 }]]);
  });

  it.each([
    { matchWinnerId: "B", selector: ".holdem-match-summary" },
    { matchWinnerId: null, selector: ".holdem-hand-summary" },
  ])(
    "정산 중 승자 이름이 바뀌면 좌석과 $selector 문구를 갱신하고 공개 연출을 이어간다",
    ({ matchWinnerId, selector }) => {
      const sound = createSoundPlayer();
      const { ui, container } = mountTable(sound);
      const { shoved, showdown: result } = createAllInViews("A");
      const showdown = { ...result, matchWinnerId };
      ui.render(shoved, raising);
      ui.render(showdown, raising);
      const card = container.querySelector(".holdem-board .holdem-card--dealt");
      const player = container.querySelector(".holdem-player .holdem-seat");
      const previousWinner = container.querySelector(".holdem-opponents .holdem-seat--winner");
      const summary = container.querySelector(selector);
      expect.assert(card);
      expect.assert(player);
      expect.assert(previousWinner);
      expect.assert(summary);
      expect(summary.textContent).toContain("Bob");
      ui.render(
        {
          ...showdown,
          seats: showdown.seats.map((seat) =>
            seat.id === "B" ? { ...seat, name: "Robin" } : seat,
          ),
        },
        raising,
      );

      expect(container.querySelector(".holdem-board .holdem-card--dealt")).toBe(card);
      expect(container.querySelector(".holdem-player .holdem-seat")).toBe(player);

      const winner = container.querySelector<HTMLElement>(".holdem-opponents .holdem-seat--winner");
      expect.assert(winner);
      expect(winner).not.toBe(previousWinner);
      expect(winner.querySelector(".holdem-name")?.textContent).toBe("Robin");
      expect(winner.style.animationName).toBe("none");

      const winningCards = winner.querySelectorAll<HTMLElement>(".holdem-card--winner");
      expect(winningCards.length).toBeGreaterThan(0);

      for (const winningCard of winningCards) {
        expect(winningCard.style.animationName).toBe("none");
      }

      const winnings = winner.querySelector<HTMLElement>(".holdem-winnings");
      expect.assert(winnings);
      expect(winnings.style.animationName).toBe("none");

      expect(container.querySelector(".holdem-opponents .holdem-card--reveal")).toBeNull();
      expect(container.querySelector(selector)).toBe(summary);
      expect(summary.textContent).toContain("Robin");
      expect(summary.getAttribute("title")).toBe(matchWinnerId === null ? summary.textContent : "");
      expect(container.querySelector(".holdem-status")?.textContent).toContain("Robin");
      expect(sound.playShowdown).toHaveBeenCalledOnce();
    },
  );

  it("같은 차례라도 허용 범위가 바뀌거나 새 핸드를 강제하면 이전 레이즈를 폐기한다", () => {
    const { ui, button, onAction } = mountTable();
    ui.render(facingBet, raising);
    button("quick-max").click();
    const previous = button("action-bet");
    const limited = { ...raising, maxBetTo: 500 };
    ui.render(facingBet, limited);
    previous.click();
    expect(onAction).not.toHaveBeenCalled();
    button("quick-max").click();
    expect(button("action-bet").textContent).toBe("Raise to 500");
    button("action-bet").focus();
    ui.render(facingBet, limited, { isNewHandForced: true });
    expect(document.activeElement).not.toBe(button("action-bet"));
    button("action-bet").click();
    expect(onAction).toHaveBeenCalledWith({ type: "raise", amount: 80 });
  });

  it("submits the selected opening bet and sizes raises after the call", () => {
    const { ui, container, button, onAction } = mountTable();
    ui.render(opening, betting);
    const slider = container.querySelector("input");

    if (slider === null) {
      throw new Error("Missing bet slider");
    }

    expect(slider.type).toBe("range");
    expect(slider.getAttribute("aria-label")).toBe("Bet");
    expect(slider.min).toBe("20");
    expect(slider.max).toBe("940");
    slider.value = "75";
    slider.dispatchEvent(new Event("input"));
    ui.setHintEnabled(false);
    expect(container.querySelector("input")).toBe(slider);
    expect(slider.value).toBe("75");
    expect(button("action-bet").textContent).toBe("Bet 75");
    expect(button("action-bet").dataset.focusKey).toBe("action-bet");
    button("action-bet").click();

    ui.render(facingBet, raising);
    const raise = button("action-bet");
    expect(raise.textContent).toBe("Raise to 80");
    expect(raise.dataset.focusKey).toBe("action-raise");
    expect(button("quick-half").textContent).toBe("1/2");
    expect(button("quick-pot").textContent).toBe("Pot");
    expect(button("quick-max").textContent).toBe("Max");
    button("quick-half").click();
    expect(raise.textContent).toBe("Raise to 140");
    raise.click();
    button("quick-pot").click();
    expect(raise.textContent).toBe("Raise to 240");
    raise.click();
    button("quick-max").click();
    expect(raise.textContent).toBe("Raise to 940");
    raise.click();

    expect(onAction.mock.calls).toEqual([
      [{ type: "bet", amount: 75 }],
      [{ type: "raise", amount: 140 }],
      [{ type: "raise", amount: 240 }],
      [{ type: "raise", amount: 940 }],
    ]);
  });

  it("keeps shortcuts bound to the current buttons without their styling classes", () => {
    const { ui, button, onAction, onNextHand } = mountTable();
    ui.render(facingBet, raising);
    button("action-call").className = "";
    expect(press("c")).toBe(true);
    expect(onAction).toHaveBeenCalledWith({ type: "call" });

    ui.render(finished, raising);
    button("next-hand").className = "";
    expect(press("c")).toBe(false);
    expect(press("Enter")).toBe(true);
    expect(onNextHand).toHaveBeenCalledOnce();
  });

  it("routes shortcuts to enabled decisions on the current turn", () => {
    const { ui, button, onAction, onNextHand } = mountTable();
    ui.render(facingBet, raising);
    expect(press("f")).toBe(true);
    expect(press("c")).toBe(true);
    expect(press("r")).toBe(true);
    button("action-bet").disabled = true;
    expect(press("r")).toBe(false);
    expect(press("n")).toBe(false);

    ui.render(opening, betting);
    expect(press("f")).toBe(false);
    expect(press("C")).toBe(true);
    expect(press("R")).toBe(true);
    expect(onAction.mock.calls).toEqual([
      [{ type: "fold" }],
      [{ type: "call" }],
      [{ type: "raise", amount: 80 }],
      [{ type: "check" }],
      [{ type: "bet", amount: 20 }],
    ]);

    ui.render(finished, raising);
    expect(press("n")).toBe(true);
    expect(press("Enter")).toBe(true);
    expect(onNextHand).toHaveBeenCalledTimes(2);
  });

  it("suspends action and hand shortcuts while an overlay covers the stage", () => {
    const { ui, onAction, onNextHand } = mountTable();
    ui.render(facingBet, raising);
    const overlay = ui.getStageOverlaySlot();
    overlay.append(document.createElement("div"));
    expect(press("m")).toBe(false);
    expect(press("f")).toBe(false);
    expect(press("c")).toBe(false);
    expect(press("r")).toBe(false);
    expect(onAction).not.toHaveBeenCalled();

    ui.render(finished, raising);
    expect(press("n")).toBe(false);
    expect(press("Enter")).toBe(false);
    expect(onNextHand).not.toHaveBeenCalled();

    overlay.replaceChildren();
    expect(press("Enter")).toBe(true);
    expect(onNextHand).toHaveBeenCalledTimes(1);
  });

  it.each(["input", "textarea", "select", "button", "a"])(
    "leaves shortcuts alone while a %s has focus",
    (tag) => {
      const { ui, container, onAction } = mountTable();
      ui.render(facingBet, raising);
      const field = document.createElement(tag);
      field.tabIndex = 0;
      container.append(field);
      field.focus();

      expect(document.activeElement).toBe(field);
      expect(press("H")).toBe(false);
      expect(press("T")).toBe(false);
      expect(press("M")).toBe(false);
      expect(press("c")).toBe(false);
      expect(onAction).not.toHaveBeenCalled();

      field.blur();
      expect(press("c")).toBe(true);
      expect(onAction).toHaveBeenCalledWith({ type: "call" });
    },
  );

  it("leaves keyboard input to descendants of the extra toolbar slot", () => {
    const { ui, onAction } = mountTable();
    ui.render(facingBet, raising);
    const mode = document.createElement("span");
    mode.tabIndex = 0;
    ui.getToolbarExtraSlot().append(mode);
    mode.focus();

    expect(document.activeElement).toBe(mode);
    expect(press("f")).toBe(false);
    expect(onAction).not.toHaveBeenCalled();
  });

  it("disposes twice without leaving listeners or rendering into the detached table", () => {
    const { ui, container, button, onAction, onNewMatch, onNextHand } = mountTable();
    ui.render(facingBet, raising);
    const root = container.querySelector(".holdem-app");
    const fold = button("action-fold");
    const restart = button("new-match");
    expect(root?.isConnected).toBe(true);

    ui.dispose();
    ui.dispose();
    expect(container.childElementCount).toBe(0);
    expect(press("f")).toBe(false);
    fold.click();
    restart.click();
    expect(onAction).not.toHaveBeenCalled();
    expect(onNewMatch).not.toHaveBeenCalled();

    ui.render(finished, raising);
    expect(container.childElementCount).toBe(0);
    expect(root?.querySelector(".holdem-action-fold")).toBe(fold);
    expect(root?.querySelector(".holdem-next-hand")).toBeNull();
    expect(press("Enter")).toBe(false);
    expect(onNextHand).not.toHaveBeenCalled();
  });
});
