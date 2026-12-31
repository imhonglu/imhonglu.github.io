// @vitest-environment happy-dom
// cspell:words haspopup
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { APP_ICON_PATHS } from "../../../../catalog/app-icon-paths.ts";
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
  const onTrackerChange = vi.fn<(isVisible: boolean) => void>();
  const onMuteChange = vi.fn<(isMuted: boolean) => void>();
  const toolbar = new HoldemToolbar({
    labels,
    signal: lifetime.signal,
    rules,
    preferences: { initialSeatCount: 4 },
    callbacks: {
      onSeatCountChange,
      onSpeedChange,
      onNewMatch,
      onHintChange,
      onTrackerChange,
      onMuteChange,
    },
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

  const popover = container.querySelector<HTMLElement>('[data-testid="holdem-settings-popover"]');
  expect.assert(popover);

  return {
    toolbar,
    container,
    button,
    popover,
    rules,
    lifetime,
    onNewMatch,
    onSeatCountChange,
    onSpeedChange,
    playClick,
    onHintChange,
    onTrackerChange,
    onMuteChange,
  };
}

/** 모바일 너비에서 시작하고 같은 미디어 쿼리로 화면 폭 변경을 알립니다. */
function mountCompactToolbar() {
  const query = window.matchMedia("(width < 40rem)");
  let isCompact = true;
  Object.defineProperty(query, "matches", { get: () => isCompact });
  const matchMedia = vi.spyOn(window, "matchMedia").mockReturnValue(query);
  onTestFinished(() => matchMedia.mockRestore());

  const mounted = mountToolbar();
  const { container, popover } = mounted;
  const primary = container.querySelector<HTMLElement>(".holdem-toolbar-primary");
  const divider = container.querySelector<HTMLElement>(".holdem-toolbar-divider");
  const section = popover.querySelector<HTMLElement>(".holdem-settings-match");
  const picker = container.querySelector<HTMLElement>(".holdem-seat-count");
  expect.assert(primary && divider && section && picker);

  function changeWidth(matches: boolean) {
    isCompact = matches;
    query.dispatchEvent(Object.assign(new Event("change"), { matches }));
  }

  return { ...mounted, matchMedia, changeWidth, primary, divider, section, picker };
}

function createTwoSeatView() {
  return projectTableView(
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
}

function press(key: string, target: EventTarget = document.body, options: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
  target.dispatchEvent(event);

  return event.defaultPrevented;
}

describe("HoldemToolbar", () => {
  it("좌측에는 모드와 매치 컨트롤을, 우측에는 소리, 설정, 규칙 버튼을 순서대로 배치한다", () => {
    const { toolbar, container, button } = mountToolbar();
    const primary = container.querySelector(".holdem-toolbar-primary");
    const utils = container.querySelector(".holdem-toolbar-utils");
    const divider = container.querySelector(".holdem-toolbar-divider");
    expect.assert(primary);
    expect.assert(utils);

    expect(Array.from(container.children)).toEqual([primary, utils]);
    expect(Array.from(primary.children)).toEqual([
      toolbar.getExtraSlot(),
      divider,
      container.querySelector(".holdem-seat-count"),
      button("new-match"),
    ]);
    expect(Array.from(utils.children)).toEqual([
      button("sound-toggle"),
      container.querySelector(".holdem-settings"),
      button("rules-toggle"),
    ]);
    expect(utils.classList).toContain("ms-auto");
    expect(utils.classList).toContain("shrink-0");
    expect(divider?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector<HTMLElement>(".holdem-settings-match")?.hidden).toBe(true);
    expect(container.querySelector(".holdem-hand, .holdem-blinds")).toBeNull();
  });

  it("소리 버튼은 아이콘만 보여도 음소거 상태에 맞는 이름과 툴팁을 유지한다", () => {
    const { toolbar, button, container } = mountToolbar();
    const labels = getHoldemLabels("en");
    const toggle = button("sound-toggle");
    expect(container.querySelector(".holdem-sound-label")?.classList).toContain("sr-only");
    expect(toggle.querySelector(".holdem-sound-icon")?.getAttribute("aria-hidden")).toBe("true");

    for (const [isMuted, name] of [
      [true, labels.soundOff],
      [false, labels.soundOn],
    ] as const) {
      toolbar.setMuted(isMuted);
      expect(toggle.getAttribute("aria-pressed")).toBe(String(!isMuted));
      expect(toggle.getAttribute("aria-label")).toBe(name);
      expect(toggle.title).toBe(name);
      expect(toggle.textContent).toBe(name);
    }
  });

  it("소리 버튼은 켜졌을 때 기본 버튼 색을 쓰고 음소거하면 배경과 아이콘 색을 낮춘다", () => {
    const { toolbar, button } = mountToolbar();
    const toggle = button("sound-toggle");

    toolbar.setMuted(false);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(toggle.classList).not.toContain("aria-pressed:bg-ink");
    expect(toggle.classList).toContain("aria-pressed:bg-elevated");
    expect(toggle.classList).toContain("aria-pressed:text-ink");

    toolbar.setMuted(true);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(toggle.classList).toContain("bg-panel");
    expect(toggle.classList).toContain("text-ink-muted");
  });

  it("설정 버튼으로 화면 표시와 속도 컨트롤이 담긴 팝오버를 여닫는다", () => {
    const { container, button, popover } = mountToolbar();
    const toggle = button("settings-toggle");
    expect(toggle.hasAttribute("aria-haspopup")).toBe(false);
    expect(toggle.getAttribute("aria-controls")).toBe(popover.id);
    expect(popover.classList).toContain("z-10");
    expect(popover.id).not.toBe("");
    expect(popover.getAttribute("role")).toBe("region");
    expect(popover.hidden).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    for (const control of [
      button("hint-toggle"),
      button("tracker-toggle"),
      container.querySelector(".holdem-speed"),
    ]) {
      expect(popover.contains(control)).toBe(true);
    }

    toggle.click();
    expect(popover.hidden).toBe(false);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    toggle.click();
    expect(popover.hidden).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("여러 툴바의 팝오버에 서로 다른 ID를 지정한다", () => {
    expect(mountToolbar().popover.id).not.toBe(mountToolbar().popover.id);
  });

  it("설정 안쪽을 누르면 팝오버를 유지하고 바깥을 누르면 포커스를 옮기지 않고 닫는다", () => {
    const { button, popover } = mountToolbar();
    const toggle = button("settings-toggle");
    const outside = button("new-match");
    outside.focus();
    toggle.click();
    for (const inside of [toggle, button("hint-toggle"), popover]) {
      inside.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      expect(popover.hidden).toBe(false);
    }

    outside.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(popover.hidden).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(outside);
  });

  it("설정 안에서 포커스를 옮기면 유지하고 밖으로 나가면 새 포커스를 유지한 채 닫는다", () => {
    const { button, popover } = mountToolbar();
    const toggle = button("settings-toggle");
    const outside = button("sound-toggle");
    toggle.focus();
    toggle.click();
    button("hint-toggle").focus();
    expect(popover.hidden).toBe(false);

    outside.focus();
    expect(popover.hidden).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(outside);
  });

  it("Escape는 열린 팝오버만 닫고 설정 버튼으로 포커스를 되돌린다", () => {
    const { button, popover } = mountToolbar();
    const toggle = button("settings-toggle");
    const hint = button("hint-toggle");
    const onKeydown = vi.fn<(event: KeyboardEvent) => void>();
    window.addEventListener("keydown", onKeydown, { capture: true });
    onTestFinished(() => window.removeEventListener("keydown", onKeydown, true));

    expect(press("Escape")).toBe(false);
    expect(onKeydown).toHaveBeenCalledOnce();
    onKeydown.mockClear();

    toggle.click();
    hint.focus();
    expect(press("Escape", hint)).toBe(true);
    expect(onKeydown).not.toHaveBeenCalled();
    expect(popover.hidden).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle);
  });

  it("닫힌 규칙 창의 빈 배경은 설정 밖에서 누른 Escape를 막지 않는다", () => {
    const { button, popover } = mountToolbar();
    button("settings-toggle").click();
    expect(press("Escape")).toBe(true);
    expect(popover.hidden).toBe(true);
  });

  it("규칙 창에 포커스가 있으면 열린 설정 팝오버가 Escape를 가로채지 않는다", () => {
    const { button, rules, popover } = mountToolbar();
    rules.toggle(true);
    const focused = document.activeElement;
    expect.assert(focused);
    button("settings-toggle").click();
    expect(popover.hidden).toBe(false);
    expect(rules.backdrop.contains(document.activeElement)).toBe(true);

    expect(press("Escape", focused)).toBe(true);
    expect(rules.isOpen()).toBe(false);
    expect(document.activeElement).toBe(rules.toggleButton);
  });

  it.each([{ isComposing: true }, { ctrlKey: true }, { repeat: true }])(
    "%o 상태의 Escape로는 팝오버를 닫지 않는다",
    (options) => {
      const { button, popover } = mountToolbar();
      button("settings-toggle").click();
      expect(press("Escape", document.body, options)).toBe(false);
      expect(popover.hidden).toBe(false);
    },
  );

  it("closeSettings는 요청한 경우에만 포커스를 되돌리고 닫힌 상태에서는 아무것도 하지 않는다", () => {
    const { toolbar, button, popover } = mountToolbar();
    const toggle = button("settings-toggle");
    const other = button("new-match");
    other.focus();

    toolbar.closeSettings(true);
    expect(document.activeElement).toBe(other);
    toggle.click();
    toolbar.closeSettings();
    expect(popover.hidden).toBe(true);
    expect(document.activeElement).toBe(other);
    toggle.click();
    toolbar.closeSettings(true);
    expect(popover.hidden).toBe(true);
    expect(document.activeElement).toBe(toggle);
  });

  it.each(["button", "method"])("규칙 창을 %s로 열면 설정 팝오버를 닫는다", (trigger) => {
    const { toolbar, rules, button, popover } = mountToolbar();
    button("settings-toggle").click();
    if (trigger === "button") {
      button("rules-toggle").click();
    } else {
      toolbar.setRulesExpanded(true);
    }

    expect(rules.isOpen()).toBe(true);
    expect(popover.hidden).toBe(true);
    expect(button("settings-toggle").getAttribute("aria-expanded")).toBe("false");
    expect(rules.backdrop.contains(document.activeElement)).toBe(true);
  });

  it("팝오버가 닫혀 있어도 H, T, M 단축키로 설정을 바꾼다", () => {
    const { toolbar, container, button, popover, onHintChange, onTrackerChange, onMuteChange } =
      mountToolbar();
    toolbar.bindShortcuts(container, document.createElement("div"));
    expect(popover.hidden).toBe(true);

    for (const key of ["h", "t", "m"]) {
      expect(press(key)).toBe(true);
    }

    expect(onHintChange.mock.calls).toEqual([[false]]);
    expect(onTrackerChange.mock.calls).toEqual([[false]]);
    expect(onMuteChange.mock.calls).toEqual([[true]]);
    for (const name of ["hint-toggle", "tracker-toggle", "sound-toggle"]) {
      expect(button(name).getAttribute("aria-pressed")).toBe("false");
    }
    expect(popover.hidden).toBe(true);
  });

  it("열린 팝오버를 유지한 채 설정 문구와 접근성 이름을 번역한다", () => {
    const { toolbar, container, button, popover } = mountToolbar();
    const toggle = button("settings-toggle");
    toggle.click();

    for (const locale of ["ko", "en"]) {
      const labels = getHoldemLabels(locale);
      toolbar.setLocale(labels);
      expect(popover.hidden).toBe(false);
      expect(toggle.textContent).toBe(labels.settings);
      expect(toggle.getAttribute("aria-label")).toBe(labels.settings);
      expect(toggle.title).toBe(labels.settings);
      expect(toggle.querySelector(".holdem-settings-icon svg")).not.toBeNull();
      expect(popover.getAttribute("aria-label")).toBe(labels.settingsMenu);
      expect(container.querySelector(".holdem-settings-display-title")?.textContent).toBe(
        labels.displaySettings,
      );
      expect(container.querySelector(".holdem-settings-display")?.getAttribute("aria-label")).toBe(
        labels.displaySettings,
      );
      expect(container.querySelector(".holdem-settings-speed-title")?.textContent).toBe(
        labels.speed,
      );
      expect(button("sound-toggle").getAttribute("aria-label")).toBe(labels.soundOn);
    }
  });

  it("모든 화면에서 소리, 설정, 규칙 버튼에 같은 크기의 아이콘만 표시한다", () => {
    const { toolbar, button } = mountToolbar();
    const labels = getHoldemLabels("en");
    for (const [key, label, iconName] of [
      ["sound", labels.soundOn, "volume"],
      ["sound", labels.soundOff, "volume-mute"],
      ["settings", labels.settings, "setting"],
      ["rules", labels.rules.toggle, "question-circle"],
    ] as const) {
      toolbar.setMuted(iconName === "volume-mute");
      const toggle = button(`${key}-toggle`);
      expect(toggle.classList).toContain("size-11");
      expect(toggle.classList).toContain("p-0");
      expect(toggle.classList).not.toContain("px-2.5");
      expect(toggle.classList).not.toContain("gap-1.5");
      expect(toggle.querySelector(`.holdem-${key}-label`)?.classList).toContain("sr-only");
      const svg = toggle.querySelector(`.holdem-${key}-icon[aria-hidden="true"] svg`);
      expect.assert(svg);
      expect(svg.getAttribute("width")).toBe("16");
      expect(svg.getAttribute("height")).toBe("16");
      expect(svg.getAttribute("fill")).toBe("currentColor");
      expect(svg.querySelector("path")?.getAttribute("d")).toBe(APP_ICON_PATHS[iconName]);
      expect(toggle.textContent).toBe(label);
      expect(toggle.getAttribute("aria-label")).toBe(label);
      expect(toggle.title).toBe(label);
    }
  });

  it("모바일에서는 단축키 안내를 화면에서 숨긴다", () => {
    const { toolbar } = mountToolbar();
    expect(toolbar.shortcutHelp.classList).toContain("max-sm:hidden");
  });

  it("40rem 미만에서는 매치 조작부를 설정 맨 위에 배치하고 제목을 번역한다", () => {
    const { toolbar, button, popover, matchMedia, primary, divider, section, picker } =
      mountCompactToolbar();
    const slot = toolbar.getExtraSlot();
    const title = section.querySelector(".holdem-settings-match-title");

    expect(matchMedia).toHaveBeenCalledWith("(width < 40rem)");
    expect(Array.from(primary.children)).toEqual([slot, divider]);
    const visibleBar = ".holdem-p2p-bar:not([data-lobby-hidden])";
    expect(primary.classList).toContain(`has-[${visibleBar}]:max-sm:basis-full`);
    const bar = document.createElement("div");
    bar.className = "holdem-p2p-bar";
    bar.setAttribute("data-lobby-hidden", "");
    slot.append(bar);
    expect(primary.querySelector(visibleBar)).toBeNull();
    bar.removeAttribute("data-lobby-hidden");
    expect(primary.querySelector(visibleBar)).toBe(bar);
    expect(slot.classList).not.toContain("max-sm:flex-auto");
    expect(slot.classList).toContain("has-[>:nth-child(2)]:flex-auto");
    expect(divider.hidden).toBe(true);
    expect(popover.firstElementChild).toBe(section);
    expect(section.hidden).toBe(false);
    expect(section.contains(picker)).toBe(true);
    expect(picker.nextElementSibling).toBe(button("new-match"));
    expect(title?.textContent).toBe("Match");

    toolbar.setLocale(getHoldemLabels("ko"));
    expect(title?.textContent).toBe("매치");
  });

  it("모바일에서 인원 선택과 새 매치 실행 후 설정을 닫고 포커스를 복원한다", () => {
    const { toolbar, button, popover, onSeatCountChange, onNewMatch } = mountCompactToolbar();
    toolbar.setLocale(getHoldemLabels("ko"));
    const toggle = button("settings-toggle");
    const seat = button("seat-count-6");
    const restart = button("new-match");

    toggle.click();
    seat.focus();
    expect(popover.hidden).toBe(false);
    seat.click();
    expect(onSeatCountChange.mock.calls).toEqual([[6]]);
    expect(popover.hidden).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle);

    toggle.click();
    restart.focus();
    expect(popover.hidden).toBe(false);
    restart.click();
    expect(onNewMatch).toHaveBeenCalledOnce();
    expect(popover.hidden).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle);
  });

  it("모바일에서 솔로 조작부를 숨기면 매치 섹션과 구분선도 숨긴다", () => {
    const { toolbar, button, section, divider, picker, changeWidth } = mountCompactToolbar();
    const view = createTwoSeatView();
    toolbar.updateState(view, { isSoloControlsVisible: false });
    expect(section.hidden).toBe(true);
    expect(divider.hidden).toBe(true);
    expect(picker.hidden).toBe(true);
    expect(button("new-match").hidden).toBe(true);

    changeWidth(false);
    expect(divider.hidden).toBe(true);
    changeWidth(true);
    expect(section.hidden).toBe(true);

    toolbar.updateState(view);
    expect(section.hidden).toBe(false);
    expect(divider.hidden).toBe(true);
    expect(picker.hidden).toBe(false);
    expect(button("new-match").hidden).toBe(false);
  });

  it("화면 폭 전환 시 매치 조작부와 상태를 유지하고 수명 종료 후에는 이동을 멈춘다", () => {
    const { toolbar, button, lifetime, changeWidth, primary, divider, section, picker } =
      mountCompactToolbar();
    const seat = button("seat-count-2");
    const restart = button("new-match");
    toolbar.updateState(createTwoSeatView(), { canStartNewMatch: false });

    changeWidth(false);
    expect(section.hidden).toBe(true);
    expect(divider.hidden).toBe(false);
    expect(picker.parentElement).toBe(primary);
    expect(divider.nextElementSibling).toBe(picker);
    expect(picker.nextElementSibling).toBe(restart);
    expect(button("seat-count-2")).toBe(seat);
    expect(seat.getAttribute("aria-pressed")).toBe("true");
    expect(seat.disabled).toBe(true);
    expect(restart.disabled).toBe(true);

    changeWidth(true);
    expect(section.hidden).toBe(false);
    expect(divider.hidden).toBe(true);
    expect(section.contains(picker)).toBe(true);
    expect(picker.nextElementSibling).toBe(restart);
    expect(button("seat-count-2")).toBe(seat);
    expect(seat.getAttribute("aria-pressed")).toBe("true");
    expect(seat.disabled).toBe(true);
    expect(restart.disabled).toBe(true);

    lifetime.abort();
    changeWidth(false);
    expect(section.hidden).toBe(false);
    expect(section.contains(picker)).toBe(true);
    expect(section.contains(restart)).toBe(true);
  });

  it("수명 신호가 중단되면 설정 버튼과 바깥 클릭, Escape를 무시한다", () => {
    const { button, popover, lifetime } = mountToolbar();
    const toggle = button("settings-toggle");
    toggle.click();
    lifetime.abort();

    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(press("Escape")).toBe(false);
    toggle.click();
    expect(popover.hidden).toBe(false);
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
    const view = createTwoSeatView();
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
    const picker = container.querySelector(".holdem-seat-count");
    expect(picker?.classList).toContain("max-sm:w-full");
    expect(picker?.classList).toContain("max-sm:*:flex-auto");
    expect(button("new-match").classList).toContain("max-sm:w-full");
    expect(button("seat-count-4").getAttribute("aria-pressed")).toBe("true");
    toolbar.updateState(view, { isSoloControlsVisible: false });
    expect(container.querySelector<HTMLElement>(".holdem-toolbar-divider")?.hidden).toBe(true);
    expect(container.querySelector<HTMLElement>(".holdem-seat-count")?.hidden).toBe(true);
    expect(container.querySelector(".holdem-toolbar-primary")?.firstElementChild).toBe(slot);
    expect(button("new-match").hidden).toBe(true);
    expect(button("seat-count-6").disabled).toBe(true);
    toolbar.setLocale(getHoldemLabels("ko"));
    toolbar.updateState(view);
    expect(toolbar.getExtraSlot().firstChild).toBe(mode);
    expect(button("seat-count-2").getAttribute("aria-pressed")).toBe("true");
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
