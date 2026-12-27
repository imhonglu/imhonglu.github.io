// @vitest-environment happy-dom
// cspell:words prefs
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { createMatch } from "../engine/create-match.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";
import { HoldemRulesDialog } from "./holdem-rules-dialog.ts";
import { HoldemToolbar } from "./holdem-toolbar.ts";

/** 규칙 창의 포커스 복귀와 확장 영역 유지를 확인할 수 있도록 문서에 연결합니다. */
function mountToolbar() {
  const lifetime = new AbortController();
  onTestFinished(() => lifetime.abort());
  const labels = getHoldemLabels("en");
  const rules = new HoldemRulesDialog({
    labels,
    onOpen: vi.fn<() => void>(),
  });
  onTestFinished(() => rules.dispose());
  const onSeatCountChange = vi.fn<(count: number) => void>();
  const onSpeedChange = vi.fn<(speed: string) => void>();
  const playClick = vi.fn<() => void>();
  const onNewMatch = vi.fn<() => void>();
  const onHintChange = vi.fn<(isEnabled: boolean) => void>();
  const toolbar = new HoldemToolbar({
    labels,
    signal: lifetime.signal,
    rules,
    preferences: { initialSeatCount: 4 },
    callbacks: { onSeatCountChange, onSpeedChange, onNewMatch, onHintChange },
    playClick,
    applySpeed: vi.fn<(speed: string) => void>(),
    readMuted: () => undefined,
    applyMuted: vi.fn<(isMuted: boolean) => void>(),
    refreshHint: vi.fn<() => void>(),
    refreshTracker: vi.fn<() => void>(),
  });
  const container = toolbar.element;
  document.body.append(container, rules.backdrop);
  onTestFinished(() => container.remove());
  function button(name: string) {
    const control = container.querySelector<HTMLButtonElement>(
      `button[data-testid="holdem-${name}"]`,
    );
    expect.assert(control);

    return control;
  }

  return {
    toolbar,
    container,
    button,
    rules,
    lifetime,
    onNewMatch,
    onSeatCountChange,
    onSpeedChange,
    playClick,
    onHintChange,
  };
}

describe("HoldemToolbar", () => {
  it("모바일에서 규칙과 설정 토글 다음 줄에 속도 선택 그룹을 배치한다", () => {
    const { container, button } = mountToolbar();
    const prefs = container.querySelector(".holdem-prefs");
    expect.assert(prefs);
    const speed = container.querySelector(".holdem-speed");
    expect(prefs.classList).toContain("gap-2");
    expect(Array.from(prefs.children)).toEqual([
      button("rules-toggle"),
      button("hint-toggle"),
      button("tracker-toggle"),
      button("sound-toggle"),
      speed,
    ]);
    expect(speed?.classList).toContain("max-sm:w-full");
    expect(container.querySelectorAll(".holdem-toolbar-divider")).toHaveLength(1);
    expect(prefs.previousElementSibling?.classList).toContain("holdem-toolbar-divider");
    expect(prefs.previousElementSibling?.getAttribute("aria-hidden")).toBe("true");
  });

  it("로비에서 배지만 숨길 수 있도록 모드 전환 영역과 배지를 함께 우측 정렬한다", () => {
    const { toolbar, container } = mountToolbar();
    const slot = toolbar.getExtraSlot();
    const badges = container.querySelector(".holdem-badges");
    const group = container.querySelector(".holdem-prefs")?.nextElementSibling;
    expect.assert(group);
    expect(Array.from(group.children)).toEqual([badges, slot]);
    expect(group.classList).toContain("ms-auto");
    expect(group.classList).toContain("max-sm:ms-0");
    expect(group.classList).toContain("max-sm:w-full");
    expect(group.classList).toContain("max-sm:justify-between");
    expect(group.classList).not.toContain("group-has-[.holdem-overlay:not(:empty)]/app:hidden");
    expect(badges?.classList).toContain("group-has-[.holdem-overlay:not(:empty)]/app:hidden");
    expect(badges?.classList).not.toContain("ms-auto");
    for (const badge of container.querySelectorAll(".holdem-hand, .holdem-blinds")) {
      expect(badge.classList).toContain("py-1");
    }
  });

  it("두 학습 도구를 선택한 상태로 시작하고 선택 색상을 적용한다", () => {
    const { button } = mountToolbar();

    for (const toggle of [button("hint-toggle"), button("tracker-toggle")]) {
      expect(toggle.getAttribute("aria-pressed")).toBe("true");
      expect(toggle.classList).toContain("aria-pressed:border-ink");
      expect(toggle.classList).toContain("aria-pressed:bg-ink");
      expect(toggle.classList).toContain("aria-pressed:text-canvas");
    }
  });

  it("언어 변경 시 선택 버튼을 유지하고 인원은 매치 갱신 후에만 선택한다", () => {
    const { toolbar, button, lifetime, onSeatCountChange, onSpeedChange, playClick } =
      mountToolbar();
    const seat = button("seat-count-6");
    const speed = button("speed-fast");
    expect(seat.classList).toContain("holdem-seat-count-6");
    expect(speed.classList).toContain("holdem-speed-fast");
    expect(speed.parentElement?.dataset.testid).toBe("holdem-speed");

    seat.click();
    speed.click();
    const labels = getHoldemLabels("ko");
    toolbar.setLocale(labels);
    expect(button("seat-count-6")).toBe(seat);
    expect(button("speed-fast")).toBe(speed);
    expect(seat.textContent).toBe(labels.seats[6]);
    expect(speed.textContent).toBe(labels.speeds.fast);
    expect(seat.getAttribute("aria-pressed")).toBe("false");
    expect(button("seat-count-4").getAttribute("aria-pressed")).toBe("true");
    expect(speed.getAttribute("aria-pressed")).toBe("true");
    expect(playClick).toHaveBeenCalledTimes(2);

    lifetime.abort();
    seat.click();
    speed.click();
    expect(onSeatCountChange.mock.calls).toEqual([[6]]);
    expect(onSpeedChange.mock.calls).toEqual([["fast"]]);
    expect(playClick).toHaveBeenCalledTimes(2);
  });

  it("4인에서 3인으로 바뀌면 인원 선택을 해제하고 2인으로 돌아오면 다시 선택한다", () => {
    const { toolbar, container, button } = mountToolbar();
    const view = projectTableView(
      createMatch(
        [
          { id: "a", kind: "human", name: "Alice" },
          { id: "b", kind: "human", name: "Bob" },
          { id: "c", kind: "human", name: "Carol" },
        ],
        undefined,
        () => 0.5,
      ),
      "a",
    );
    const selectedSeats = () =>
      Array.from(container.querySelectorAll('.holdem-seat-count button[aria-pressed="true"]'));

    expect(selectedSeats()).toEqual([button("seat-count-4")]);
    toolbar.updateState(view);
    expect(selectedSeats()).toHaveLength(0);
    toolbar.updateState({ ...view, seats: view.seats.slice(0, 2) });
    expect(selectedSeats()).toEqual([button("seat-count-2")]);
  });

  it("인원과 속도 선택 그룹의 곡률을 유지하고 P2P 전환 중에도 확장 요소를 보존한다", () => {
    const { toolbar, button, container, onNewMatch, onSeatCountChange } = mountToolbar();
    const view = projectTableView(
      createMatch(
        [
          { id: "a", kind: "human", name: "Alice" },
          { id: "b", kind: "human", name: "Bob" },
        ],
        undefined,
        () => 0.5,
      ),
      "a",
    );
    const slot = toolbar.getExtraSlot();
    const mode = document.createElement("button");
    slot.append(mode);
    for (const selector of [".holdem-seat-count", ".holdem-speed"]) {
      const group = container.querySelector(selector);
      expect(group?.getAttribute("role")).toBe("group");
      expect(group?.classList).toContain("rounded-lg");
      expect(group?.classList).toContain("p-1");
      expect(group?.children).toHaveLength(3);
      for (const control of group?.children ?? []) {
        expect(control.classList).toContain("rounded-sm");
      }
    }
    expect(container.querySelector(".holdem-seat-count")?.classList).toContain("max-sm:flex-auto");
    expect(button("seat-count-4").getAttribute("aria-pressed")).toBe("true");
    toolbar.updateState(view, { isSoloControlsVisible: false });
    expect(container.querySelector<HTMLElement>(".holdem-toolbar-divider")?.hidden).toBe(true);
    expect(button("new-match").hidden).toBe(true);
    expect(button("seat-count-6").disabled).toBe(true);
    const labels = getHoldemLabels("ko");
    toolbar.setLocale(labels);
    toolbar.updateState(view);
    expect(toolbar.getExtraSlot().firstChild).toBe(mode);
    expect(button("seat-count-2").getAttribute("aria-pressed")).toBe("true");
    const blinds = container.querySelector("button.holdem-blinds");
    expect(blinds?.getAttribute("data-term")).toBe("table:blinds");
    expect(blinds?.textContent).toBe(`${labels.blinds} 10/20`);
    expect(container.querySelector(".holdem-hand")?.textContent).toBe(`${labels.hand} #1`);
    button("seat-count-6").click();
    button("new-match").click();
    expect(onSeatCountChange.mock.calls).toEqual([[6]]);
    expect(onNewMatch).toHaveBeenCalledOnce();
  });

  it("규칙 버튼을 중복 생성하지 않고 열림 상태와 포커스를 규칙 창과 공유한다", () => {
    const { toolbar, rules, button } = mountToolbar();
    const toggle = button("rules-toggle");
    expect(toggle).toBe(rules.toggleButton);
    toggle.focus();
    expect(document.activeElement).toBe(toggle);
    toolbar.setRulesExpanded(true);
    const dialog = rules.backdrop.firstElementChild;
    expect.assert(dialog);
    toolbar.setRulesExpanded(true);
    expect(rules.backdrop.firstElementChild).toBe(dialog);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    toolbar.setRulesExpanded(false);
    expect(rules.isOpen()).toBe(false);
    expect(document.activeElement).toBe(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("언어 변경 후에도 설정을 유지하고 수명 신호가 중단되면 클릭을 무시한다", () => {
    const { toolbar, button, lifetime, onHintChange, onNewMatch } = mountToolbar();
    button("speed-fast").click();
    button("sound-toggle").click();
    button("hint-toggle").click();
    toolbar.setLocale(getHoldemLabels("ko"));
    expect(button("speed-fast").getAttribute("aria-pressed")).toBe("true");
    expect(button("sound-toggle").textContent).toBe(getHoldemLabels("ko").soundOff);
    expect(button("hint-toggle").getAttribute("aria-pressed")).toBe("false");
    lifetime.abort();
    button("hint-toggle").click();
    button("new-match").click();
    expect(onHintChange.mock.calls).toEqual([[false]]);
    expect(onNewMatch).not.toHaveBeenCalled();
  });
});
