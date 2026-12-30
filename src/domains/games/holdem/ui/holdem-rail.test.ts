// @vitest-environment happy-dom
// cspell:words preflop
import { describe, expect, it, onTestFinished } from "vitest";

import { analyzeHandHint } from "../engine/analyze-hand-hint.ts";
import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import type { Card } from "../types/card.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";
import { HoldemRail, type HoldemRailOptions } from "./holdem-rail.ts";

const en = getHoldemLabels("en");
const ko = getHoldemLabels("ko");
const hole: Card[] = [
  { rank: 14, suit: "hearts" },
  { rank: 13, suit: "hearts" },
];
const flop: Card[] = [
  { rank: 12, suit: "hearts" },
  { rank: 11, suit: "diamonds" },
  { rank: 2, suit: "hearts" },
];
const hint = analyzeHandHint(hole, flop);
const match = createMatch(
  [
    { id: "A", name: "Alice", kind: "human" },
    { id: "B", name: "Bob", kind: "human" },
  ],
  undefined,
  () => 0.5,
);
const callView = projectTableView(applyAction(match, { type: "call" }), "A");

/** 포커스 이동과 패널 연결을 확인할 수 있도록 레일을 문서에 붙입니다. */
function mountRail(options: Pick<HoldemRailOptions, "isTrackerVisible"> = {}) {
  const controller = new AbortController();
  onTestFinished(() => controller.abort());
  const rail = new HoldemRail({ labels: en, signal: controller.signal, ...options });
  const { element } = rail;
  document.body.append(element);
  onTestFinished(() => element.remove());

  const tracker = element.querySelector<HTMLButtonElement>(
    '[data-testid="holdem-mobile-tracker-toggle"]',
  );
  const log = element.querySelector<HTMLButtonElement>('[data-testid="holdem-mobile-log-toggle"]');
  const slot = element.querySelector<HTMLElement>('[data-testid="holdem-tracker-slot"]');
  const history = element.querySelector<HTMLElement>(".holdem-log");
  expect.assert(tracker);
  expect.assert(log);
  expect.assert(slot);
  expect.assert(history);

  return { rail, element, tracker, log, slot, history, controller };
}

describe("HoldemRail", () => {
  it("두 레일의 모바일 버튼을 각각 고유한 패널에 연결한다", () => {
    const ids = [mountRail(), mountRail()].flatMap(({ tracker, log, slot, history }) => {
      expect(tracker.getAttribute("aria-controls")).toBe(slot.id);
      expect(log.getAttribute("aria-controls")).toBe(history.id);

      return [slot.id, history.id];
    });

    expect(ids).not.toContain("");
    expect(new Set(ids).size).toBe(4);
  });

  it("처음부터 트래커를 끄면 언어를 바꿔도 기록 버튼만 표시한다", () => {
    const { rail, tracker, log, slot } = mountRail({ isTrackerVisible: false });
    expect(tracker.hidden).toBe(true);
    expect(tracker.getAttribute("aria-expanded")).toBe("false");
    expect(slot.childElementCount).toBe(0);

    rail.setLocale(ko);
    expect(tracker.hidden).toBe(true);
    expect(log.hidden).toBe(false);
    expect(log.textContent).toBe("기록 (0)");
  });

  it("한 번에 한 패널만 펼치고 같은 버튼을 다시 누르면 접는다", () => {
    const { tracker, log, slot, history } = mountRail();
    const expanded = () => [
      tracker.getAttribute("aria-expanded"),
      slot.dataset.mobileOpen,
      log.getAttribute("aria-expanded"),
      history.dataset.mobileOpen,
    ];

    expect(tracker.hidden).toBe(false);
    expect(expanded()).toEqual(["false", "false", "false", "false"]);
    tracker.click();
    expect(expanded()).toEqual(["true", "true", "false", "false"]);
    log.click();
    expect(expanded()).toEqual(["false", "false", "true", "true"]);
    log.click();
    expect(expanded()).toEqual(["false", "false", "false", "false"]);
  });

  it("이미 처리된 Escape는 무시하고 다음 Escape에 패널을 접어 포커스를 돌려준다", () => {
    const { rail, tracker, log, slot } = mountRail();
    rail.renderTracker(hint, true, en);
    tracker.click();
    const term = slot.querySelector<HTMLButtonElement>(".holdem-tracker-category");
    expect.assert(term);
    term.focus();
    const escape = () =>
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    const handled = escape();
    handled.preventDefault();
    term.dispatchEvent(handled);
    expect(tracker.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(term);

    expect(term.dispatchEvent(escape())).toBe(false);
    expect(tracker.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(tracker);

    log.click();
    tracker.focus();
    expect(tracker.dispatchEvent(escape())).toBe(false);
    expect(log.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(log);
  });

  it("트래커를 끄면 슬롯을 비우고 트래커 패널만 접는다", () => {
    const { rail, tracker, slot, log } = mountRail();
    rail.renderTracker(hint, true, en);
    expect(slot.querySelector('[data-testid="holdem-tracker"]')).not.toBeNull();
    tracker.click();
    rail.renderTracker(hint, false, en);
    expect(slot.childElementCount).toBe(0);
    expect(slot.dataset.mobileOpen).toBe("false");
    expect(tracker.hidden).toBe(true);
    expect(tracker.textContent).toBe("Tracker");
    expect(tracker.getAttribute("aria-expanded")).toBe("false");

    rail.renderTracker(hint, true, en);
    expect(tracker.hidden).toBe(false);
    expect(tracker.getAttribute("aria-expanded")).toBe("false");
    log.click();
    rail.renderTracker(hint, false, en);
    expect(log.getAttribute("aria-expanded")).toBe("true");
  });

  it("언어를 바꾸면 영역 이름과 제목, 건수, 모바일 요약을 함께 갱신한다", () => {
    const { rail, element, tracker, log, slot, history } = mountRail();
    const bar = element.querySelector('[data-testid="holdem-mobile-rail-bar"]');
    const title = element.querySelector(".holdem-log-title");
    const count = element.querySelector(".holdem-log-count");
    expect(bar?.getAttribute("role")).toBe("region");
    expect(bar?.getAttribute("aria-label")).toBe("Table tools");
    expect(title?.textContent).toBe("Hand log");
    expect(tracker.textContent).toBe("Tracker");
    expect(log.textContent).toBe("Log (0)");

    rail.renderHistory(callView, en, false);
    rail.renderTracker(hint, true, en);
    expect(tracker.textContent).toBe("Tracker · 18 outs 62%");
    expect(log.textContent).toBe("Log (1)");
    expect(count?.textContent).toBe("1");

    rail.setLocale(ko);
    expect(bar?.getAttribute("aria-label")).toBe("보조 정보");
    expect(title?.textContent).toBe("진행 기록");
    expect(tracker.textContent).toBe("트래커 · 18 아웃 62%");
    expect(log.textContent).toBe("기록 (1)");
    expect(count?.textContent).toBe("1건");
    expect(slot.querySelector(".holdem-tracker-title")?.textContent).toBe("Deck Tracker");
    expect(history.querySelector(".holdem-log-street")?.textContent).toBe("Preflop");

    rail.renderTracker(hint, true, ko);
    rail.renderHistory(callView, ko, false);
    expect(slot.querySelector(".holdem-tracker-title")?.textContent).toBe("덱 트래커");
    expect(history.querySelector(".holdem-log-street")?.textContent).toBe("프리플롭");
  });

  it("프리플롭은 첫 드로우, 턴은 전체 아웃, 리버는 현재 족보를 요약한다", () => {
    const { rail, tracker } = mountRail();
    rail.renderTracker(analyzeHandHint(hole, []), true, en);
    expect(tracker.textContent).toBe("Tracker · 6 outs 32%");

    const turn: Card[] = [...flop, { rank: 7, suit: "clubs" }];
    rail.renderTracker(analyzeHandHint(hole, turn), true, en);
    expect(tracker.textContent).toBe("Tracker · 18 outs 39%");

    const river: Card[] = [...turn, { rank: 14, suit: "clubs" }];
    rail.renderTracker(analyzeHandHint(hole, river), true, en);
    expect(tracker.textContent).toBe("Tracker · One Pair · A");
  });

  it("renderHistory만 호출해도 목록과 건수 배지, 모바일 기록 건수를 함께 갱신한다", () => {
    const { rail, history, log } = mountRail();
    const count = history.querySelector(".holdem-log-count");

    rail.renderHistory(callView, en, true);
    expect(history.querySelectorAll(".holdem-entry")).toHaveLength(1);
    expect(history.querySelector(".holdem-entry--latest .holdem-name")?.textContent).toBe("Alice");
    expect(count?.textContent).toBe("1");
    expect(log.textContent).toBe("Log (1)");

    const [entry] = callView.log;
    expect.assert(entry);
    const longView = { ...callView, log: Array.from({ length: 13 }, () => entry) };
    rail.renderHistory(longView, en, false);
    expect(history.querySelector(".holdem-entry--latest")).toBeNull();
    expect(history.querySelectorAll(".holdem-entry")).toHaveLength(12);
    expect(count?.textContent).toBe("13");
    expect(log.textContent).toBe("Log (13)");

    rail.renderHistory(projectTableView(match, "A"), en, false);
    expect(history.querySelectorAll(".holdem-entry")).toHaveLength(0);
    expect(history.querySelector(".holdem-empty-log")?.textContent).toBe("No actions yet.");
    expect(count?.textContent).toBe("0");
    expect(log.textContent).toBe("Log (0)");
  });

  it("수명이 끝나면 클릭과 Escape로 패널 상태가 바뀌지 않는다", () => {
    const { controller, tracker, log } = mountRail();
    log.click();
    controller.abort();
    tracker.click();
    log.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(log.getAttribute("aria-expanded")).toBe("true");
    expect(tracker.getAttribute("aria-expanded")).toBe("false");
  });
});
