// @vitest-environment happy-dom
// cspell:words allin keycap keycaps valuetext
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { getLegalActions } from "../engine/get-legal-actions.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import type { PlayerAction } from "../types/game.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";
import { HoldemTermTooltip } from "./holdem-term-tooltip.ts";
import { renderActions } from "./render-actions.ts";

const match = createMatch(
  [
    { id: "A", name: "Alice", kind: "human" },
    { id: "B", name: "Bob", kind: "human" },
  ],
  { startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  () => 0.5,
);
const opening = projectTableView(match, "A");
const raising = getLegalActions(match);

/** 한 차례의 액션 영역을 만들고 액션 제출과 베팅 금액 선택을 따로 기록합니다. */
function renderTurn(view = opening, legal = raising, labels = getHoldemLabels("en")) {
  const controller = new AbortController();
  onTestFinished(() => controller.abort());
  const decisions: PlayerAction[] = [];
  let presetCount = 0;
  const { element, shortcuts } = renderActions(
    view,
    legal,
    labels,
    (action) => decisions.push(action),
    () => {
      presetCount++;
    },
    controller.signal,
  );

  function button(name: string) {
    const control = element.querySelector(`button.holdem-${name}[data-testid="holdem-${name}"]`);

    if (!(control instanceof HTMLButtonElement)) {
      throw new Error(`Missing button ${name}`);
    }

    return control;
  }

  function slider() {
    const input = element.querySelector('input.holdem-slider[type="range"]');

    if (!(input instanceof HTMLInputElement)) {
      throw new Error("Missing sizing slider");
    }

    return input;
  }

  return {
    controller,
    element,
    shortcuts,
    button,
    slider,
    decisions,
    get presetCount() {
      return presetCount;
    },
  };
}

function expectActionTerm(button: HTMLButtonElement, term: string) {
  expect(button.dataset.term).toBe(term);
  expect(button.dataset.termMode).toBe("hover");
  expect(button.dataset.termDelay).toBe("action");
}

describe("renderActions", () => {
  it("액션 영역 맨 위에 내 차례와 콜에 필요한 금액을 표시한다", () => {
    const { element } = renderTurn();
    const header = element.firstElementChild;
    expect.assert(header);
    expect(header.classList).toContain("holdem-actions-header");
    expect(header.classList).toContain("justify-between");
    expect(header.classList).toContain("border-b");
    const turn = header.firstElementChild;
    expect(turn?.textContent).toBe(getHoldemLabels("en").yourTurnAction);
    expect(turn?.classList).toContain("text-caution");
    expect(turn?.querySelector('[aria-hidden="true"]')?.classList).toContain("bg-caution");
    expect(header.lastElementChild?.textContent).toBe("Call 10");
    expect(header.lastElementChild?.classList).toContain("tabular-nums");
  });

  it("체크할 수 있으면 현재 언어로 내 차례와 팟을 표시한다", () => {
    const called = applyAction(match, { type: "call" });
    const labels = getHoldemLabels("ko");
    const { element } = renderTurn(projectTableView(called, "B"), getLegalActions(called), labels);
    const header = element.querySelector(".holdem-actions-header");

    expect(header?.firstElementChild?.textContent).toBe(labels.yourTurnAction);
    expect(header?.lastElementChild?.textContent).toBe("팟 40");
  });

  it("슬라이더의 최소 조작 폭을 유지하고 공간이 부족하면 프리셋을 다음 줄로 보낸다", () => {
    const { element, slider } = renderTurn();
    const sizing = element.querySelector(".holdem-sizing");
    expect(element.classList).toContain("max-sm:gap-2");
    expect(sizing?.querySelector("[data-term]")).toBeNull();
    expect(sizing?.classList).toContain("flex-wrap");
    expect(sizing?.classList).toContain("gap-2");
    expect(sizing?.classList).toContain("max-sm:gap-1.5");
    const track = slider().parentElement;
    expect(track?.parentElement).toBe(sizing);
    expect(track?.classList).toContain("min-w-[8rem]!");
    expect(track?.classList).toContain("max-sm:min-w-[6rem]!");
    expect(track?.classList).toContain("flex-1");
    expect(sizing?.querySelector("button")?.parentElement?.classList).toContain("max-sm:gap-1");
    expect(slider().classList).toContain("w-full");
  });

  it("세 프리셋 모두 기본 경계와 호버 경계를 구분한다", () => {
    const { element } = renderTurn();
    const presets = element.querySelectorAll(".holdem-sizing button");
    expect(presets).toHaveLength(3);

    for (const preset of presets) {
      expect(preset.classList).toContain("shrink-0");
      expect(preset.classList).toContain("border-control");
      expect(preset.classList).toContain("enabled:hover:border-ink");
      expect(preset.classList).toContain("enabled:hover:bg-panel");
    }
  });

  it("폴드 버튼에 260ms 동안 마우스를 올리면 설명이 열리고 클릭하면 즉시 닫히며 한 번만 폴드한다", () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });

    const { element, button, decisions } = renderTurn();
    document.body.append(element);
    onTestFinished(() => element.remove());
    const fold = getHoldemLabels("en").terms["action:fold"];
    const tooltip = new HoldemTermTooltip({
      root: element,
      resolve: (key) => (key === "action:fold" ? fold : null),
    });
    onTestFinished(() => tooltip.dispose());
    const control = button("action-fold");

    control.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
    vi.advanceTimersByTime(259);
    expect(tooltip.isOpen()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(tooltip.isOpen()).toBe(true);
    expect(element.querySelector('[role="tooltip"]')?.textContent).toContain(fold.summary);
    expect(decisions).toEqual([]);

    control.click();
    expect(tooltip.isOpen()).toBe(false);
    expect(decisions).toEqual([{ type: "fold" }]);
  });

  it("maps fold, call and raise to the rendered buttons and leaves all-in click-only", () => {
    const { button, shortcuts, decisions, element } = renderTurn();

    expect(shortcuts.f).toBe(button("action-fold"));
    expect(shortcuts.c).toBe(button("action-call"));
    expect(shortcuts.r).toBe(button("action-bet"));
    expect(shortcuts.f?.textContent).toBe("Fold");
    expect(shortcuts.c?.textContent).toBe("Call 10");
    expect(shortcuts.r?.textContent).toBe("Raise to 40");
    expectActionTerm(button("action-fold"), "action:fold");
    expectActionTerm(button("action-call"), "action:call");
    expectActionTerm(button("action-bet"), "action:raise");
    const keycaps = element.querySelectorAll<HTMLElement>(
      '.holdem-buttons button > kbd.holdem-keycap[aria-hidden="true"]',
    );
    expect(Array.from(keycaps, (keycap) => keycap.dataset.shortcut)).toEqual(["F", "C", "R"]);

    for (const keycap of keycaps) {
      expect(keycap.classList).toContain("max-sm:hidden");
    }

    expect(element.querySelectorAll(".holdem-buttons button")).toHaveLength(4);
    shortcuts.f?.click();
    shortcuts.c?.click();
    shortcuts.r?.click();
    const allIn = button("action-allin");
    expectActionTerm(allIn, "action:all-in");
    expect(allIn.classList).toContain("border-danger");
    expect(allIn.classList).toContain("bg-danger-surface");
    expect(allIn.classList).toContain("text-danger");
    allIn.click();
    expect(decisions).toEqual([
      { type: "fold" },
      { type: "call" },
      { type: "raise", amount: 40 },
      { type: "all-in" },
    ]);
  });

  it("maps check and bet without fold and submits the slider's current total", () => {
    const flop = applyAction(applyAction(match, { type: "call" }), { type: "check" });
    const { button, slider, shortcuts, decisions, element } = renderTurn(
      projectTableView(flop, "B"),
      getLegalActions(flop),
    );

    expect(shortcuts.f).toBeUndefined();
    expect(element.querySelector(".holdem-action-fold, .holdem-action-call")).toBeNull();
    expect(shortcuts.c).toBe(button("action-check"));
    expect(shortcuts.r).toBe(button("action-bet"));
    expectActionTerm(button("action-check"), "action:check");
    expectActionTerm(button("action-bet"), "action:bet");
    expect(shortcuts.c?.querySelector('[data-shortcut="C"]')).not.toBeNull();
    expect(element.querySelector(".holdem-sizing-delta")).toBeNull();
    shortcuts.c?.click();
    const input = slider();
    expect(input.getAttribute("aria-label")).toBe("Bet");
    expect(input.min).toBe("20");
    expect(input.max).toBe("980");
    expect(shortcuts.r?.textContent).toBe("Bet 20");
    input.value = "75";
    input.dispatchEvent(new Event("input"));
    expect(shortcuts.r?.textContent).toBe("Bet 75");
    expect(shortcuts.r?.querySelector('[data-shortcut="R"]')).not.toBeNull();
    shortcuts.r?.click();
    expect(decisions).toEqual([{ type: "check" }, { type: "bet", amount: 75 }]);
  });

  it("updates the extra chips beyond the small blind for slider input and presets", () => {
    const turn = renderTurn();
    const input = turn.slider();
    const delta = turn.element.querySelector(".holdem-sizing .holdem-sizing-delta");
    expect(delta?.classList).toContain("max-sm:hidden");
    expect(delta?.textContent).toBe("+30 more");
    expect(input.getAttribute("aria-valuetext")).toBe("Raise to 40 (+30 more)");
    expect(input.title).toBe("Raise to 40 (+30 more)");

    input.value = "50";
    input.dispatchEvent(new Event("input"));
    expect(delta?.textContent).toBe("+40 more");
    expect(input.getAttribute("aria-valuetext")).toBe("Raise to 50 (+40 more)");
    expect(input.title).toBe("Raise to 50 (+40 more)");

    turn.button("quick-pot").click();
    expect(delta?.textContent).toBe("+50 more");
    expect(input.getAttribute("aria-valuetext")).toBe("Raise to 60 (+50 more)");
    expect(input.title).toBe("Raise to 60 (+50 more)");
    expect(turn.shortcuts.r?.textContent).toBe("Raise to 60");
    expect(turn.shortcuts.r?.querySelector('[data-shortcut="R"]')).not.toBeNull();
  });

  it("uses the viewer's big blind and localized raise wording", () => {
    const called = applyAction(match, { type: "call" });
    const turn = renderTurn(
      projectTableView(called, "B"),
      getLegalActions(called),
      getHoldemLabels("ko"),
    );
    expect(turn.element.querySelector(".holdem-sizing-delta")?.textContent).toBe("+20 추가");
    expect(turn.slider().getAttribute("aria-valuetext")).toBe("레이즈 40 (+20 추가)");
    expect(turn.slider().title).toBe("레이즈 40 (+20 추가)");
  });

  it("omits the extra amount when raising without a prior bet on this street", () => {
    const flop = applyAction(applyAction(match, { type: "call" }), { type: "check" });
    const bet = applyAction(flop, { type: "bet", amount: 50 });
    const turn = renderTurn(projectTableView(bet, "A"), getLegalActions(bet));
    expect(turn.shortcuts.r?.textContent).toBe("Raise to 100");
    expect(turn.element.querySelector(".holdem-sizing-delta")).toBeNull();
    expect(turn.slider().hasAttribute("aria-valuetext")).toBe(false);
  });

  it("omits sizing, all-in and the raise shortcut when betting cannot reopen", () => {
    const { element, button, shortcuts } = renderTurn(opening, {
      ...raising,
      canRaise: false,
      canAllIn: false,
      minBetTo: 0,
    });

    expect(
      element.querySelector(".holdem-sizing, .holdem-action-allin, .holdem-action-bet"),
    ).toBeNull();
    expect(element.querySelectorAll("button")).toHaveLength(2);
    expect(shortcuts.f).toBe(button("action-fold"));
    expect(shortcuts.c).toBe(button("action-call"));
    expect(shortcuts.r).toBeUndefined();
  });

  it("offers no buttons or shortcuts without legal actions", () => {
    const { element, shortcuts } = renderTurn(opening, getLegalActions(match, "B"));

    expect(element.querySelector("button, input")).toBeNull();
    expect(shortcuts).toEqual({});
  });

  it("rounds half the pot after calling and adds the current bet to each pot preset", () => {
    const turn = renderTurn({ ...opening, pot: 101 });
    const input = turn.slider();
    expect(input.getAttribute("aria-label")).toBe("Raise to");

    for (const [name, label, total] of [
      ["quick-half", "1/2", 76],
      ["quick-pot", "Pot", 131],
      ["quick-max", "Max", 1000],
    ] satisfies [string, string, number][]) {
      const preset = turn.button(name);
      expect(preset.textContent).toBe(label);
      preset.click();
      expect(input.valueAsNumber).toBe(total);
      expect(turn.shortcuts.r?.textContent).toBe(`Raise to ${total}`);
    }

    expect(turn.presetCount).toBe(3);
    expect(turn.decisions).toEqual([]);
    turn.shortcuts.r?.click();
    expect(turn.decisions).toEqual([{ type: "raise", amount: 1000 }]);
  });

  it("keeps the raise label and submitted amount within the slider limits", () => {
    const turn = renderTurn();
    const input = turn.slider();

    for (const [value, total] of [
      [1001, 1000],
      [39, 40],
    ]) {
      input.value = String(value);
      input.dispatchEvent(new Event("input"));
      expect(turn.shortcuts.r?.textContent).toBe(`Raise to ${total}`);
      turn.shortcuts.r?.click();
    }

    expect(turn.decisions).toEqual([
      { type: "raise", amount: 1000 },
      { type: "raise", amount: 40 },
    ]);
    expect(turn.presetCount).toBe(0);
  });

  it("clamps presets to both legal limits before submitting", () => {
    const turn = renderTurn({ ...opening, pot: 101 }, { ...raising, minBetTo: 80, maxBetTo: 120 });
    const input = turn.slider();
    turn.button("quick-pot").click();
    expect(input.valueAsNumber).toBe(120);
    expect(turn.shortcuts.r?.textContent).toBe("Raise to 120");
    turn.shortcuts.r?.click();
    turn.button("quick-half").click();
    expect(input.valueAsNumber).toBe(80);
    expect(turn.shortcuts.r?.textContent).toBe("Raise to 80");
    turn.shortcuts.r?.click();
    expect(turn.decisions).toEqual([
      { type: "raise", amount: 120 },
      { type: "raise", amount: 80 },
    ]);
  });

  it("removes input, preset and decision listeners when the turn is aborted", () => {
    const turn = renderTurn();
    const input = turn.slider();
    turn.controller.abort();

    input.value = "70";
    input.dispatchEvent(new Event("input"));

    for (const button of turn.element.querySelectorAll("button")) {
      button.click();
    }

    expect(turn.shortcuts.r?.textContent).toBe("Raise to 40");
    expect(input.valueAsNumber).toBe(70);
    expect(turn.presetCount).toBe(0);
    expect(turn.decisions).toEqual([]);
  });
});
