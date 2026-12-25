// @vitest-environment happy-dom
// cspell:words describedby
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { HoldemTermTooltip, type HoldemTermTooltipOptions } from "./holdem-term-tooltip.ts";

const pair = {
  title: "One pair",
  badge: "Hand",
  summary: "Two cards of the same rank.",
  example: { cards: "A♠ A♥ K♦ 8♣ 3♠", coreCount: 2 },
};
const fold = { title: "Fold", badge: "Action", summary: "Give up your hand." };

/** 테스트마다 교체 가능한 테이블 영역과 독립된 툴팁을 제공합니다. */
function setup(options: Partial<Omit<HoldemTermTooltipOptions, "root">> = {}) {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });

  const root = document.createElement("div");
  document.body.append(root);
  onTestFinished(() => root.remove());
  const dock = document.createElement("div");
  const term = document.createElement("button");
  term.dataset.term = "pair";
  const action = document.createElement("button");
  action.dataset.term = "fold";
  action.dataset.termMode = "hover";
  action.dataset.termDelay = "action";
  const label = document.createElement("span");
  label.textContent = "Fold";
  action.append(label);
  dock.append(term, action);
  root.append(dock);

  const tooltip = new HoldemTermTooltip({
    root,
    resolve: (key) => (key === "pair" ? pair : key === "fold" ? fold : null),
    ...options,
  });
  onTestFinished(() => tooltip.dispose());
  const layer = root.querySelector<HTMLElement>(':scope > .holdem-term-tooltip[role="tooltip"]');
  expect.assert(layer);

  return { root, dock, term, action, label, tooltip, layer };
}

function pointer(target: Element, type: string, pointerType = "mouse", relatedTarget?: Element) {
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType, relatedTarget }));
}

function escapeFrom(target: Element) {
  const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  target.dispatchEvent(event);

  return event;
}

describe("HoldemTermTooltip", () => {
  it("resize 등록에 실패하면 먼저 등록한 scroll 리스너를 중단하고 툴팁을 제거한다", () => {
    const root = document.createElement("div");
    const failure = new Error("Cannot register resize");
    const addListener = window.addEventListener.bind(window);
    const listen = vi.spyOn(window, "addEventListener");
    onTestFinished(() => listen.mockRestore());
    listen.mockImplementation((type, listener, options) => {
      if (type === "resize") {
        throw failure;
      }
      addListener(type, listener, options);
    });

    expect(() => {
      new HoldemTermTooltip({ root, resolve: () => null });
    }).toThrow(failure);

    const scroll = listen.mock.calls.find(([type]) => type === "scroll")?.[2];
    expect(scroll).toMatchObject({ signal: { aborted: true } });
    expect(root.childElementCount).toBe(0);
  });

  it.each(["pinned", "hover"])("%s 상태를 유지하면서 새 언어와 위치를 반영한다", (mode) => {
    let content = pair;
    const { term, tooltip, layer } = setup({
      resolve: (key) => (key === "pair" ? content : null),
    });
    const bounds = vi.spyOn(term, "getBoundingClientRect");
    onTestFinished(() => bounds.mockRestore());
    bounds.mockReturnValue(new DOMRect(200, 150, 40, 20));

    if (mode === "pinned") {
      term.click();
    } else {
      pointer(term, "pointerover");
      vi.advanceTimersByTime(100);
    }

    expect(layer.querySelector("strong")?.textContent).toBe("One pair");
    const left = parseInt(layer.style.left, 10);
    content = {
      ...pair,
      title: "원 페어",
      badge: "족보",
      summary: "숫자가 같은 카드 두 장입니다.",
    };
    bounds.mockReturnValue(new DOMRect(240, 150, 40, 20));
    tooltip.refresh();

    expect(tooltip.isOpen()).toBe(true);
    expect(layer.querySelector("strong")?.textContent).toBe(content.title);
    expect(layer.textContent).toContain(content.badge);
    expect(layer.querySelector("p")?.textContent).toBe(content.summary);
    expect(layer.style.left).toBe(`${left + 40}px`);
    expect(term.getAttribute("aria-describedby")).toBe(layer.id);
    expect(term.getAttribute("aria-expanded")).toBe(mode === "pinned" ? "true" : null);
    pointer(term, "pointerout");
    vi.advanceTimersByTime(120);
    expect(tooltip.isOpen()).toBe(mode === "pinned");
  });

  it("갱신할 설명이 없으면 툴팁을 닫고 기존 접근성 속성을 복원한다", () => {
    const resolve = vi
      .fn<HoldemTermTooltipOptions["resolve"]>()
      .mockReturnValueOnce(pair)
      .mockReturnValue(null);
    const { term, tooltip } = setup({ resolve });
    term.setAttribute("aria-describedby", "hint");
    term.setAttribute("aria-expanded", "false");
    term.click();
    expect(tooltip.isOpen()).toBe(true);
    tooltip.refresh();
    expect(tooltip.isOpen()).toBe(false);
    expect(term.getAttribute("aria-describedby")).toBe("hint");
    expect(term.getAttribute("aria-expanded")).toBe("false");
  });

  it("describes a hovered hand with highlighted core cards until the leave delay expires", () => {
    const { term, tooltip, layer } = setup({ hoverDelayMs: 40, leaveDelayMs: 60 });
    expect(layer.hidden).toBe(true);
    expect(layer.classList.contains("fixed")).toBe(true);
    expect(layer.classList.contains("z-30")).toBe(true);
    expect(layer.classList).toContain("max-h-[min(60dvh,20rem)]");
    expect(layer.classList).toContain("overflow-y-auto");
    pointer(term, "pointerover");
    vi.advanceTimersByTime(39);
    expect(tooltip.isOpen()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(tooltip.isOpen()).toBe(true);
    expect(layer.id).not.toBe("");
    expect(term.getAttribute("aria-describedby")).toBe(layer.id);
    expect(term.hasAttribute("aria-expanded")).toBe(false);
    expect(layer.querySelector(".text-sm")?.textContent).toBe(pair.title);
    expect(layer.textContent).toContain(pair.badge);
    expect(layer.textContent).toContain(pair.summary);
    const chips = layer.querySelectorAll(".font-mono.text-xs[lang=en]");
    expect(Array.from(chips, (chip) => chip.textContent)).toEqual(["A♠", "A♥", "K♦", "8♣", "3♠"]);

    for (const [index, chip] of chips.entries()) {
      const surface = index < 2 ? ".border-caution.bg-caution-surface" : ".border-line.bg-canvas";
      expect(chip.matches(surface)).toBe(true);
      expect(chip.matches(index === 1 || index === 2 ? ".text-danger" : ".text-ink")).toBe(true);
    }

    pointer(term, "pointerout");
    vi.advanceTimersByTime(59);
    expect(layer.hidden).toBe(false);
    vi.advanceTimersByTime(1);
    expect(layer.hidden).toBe(true);
    expect(term.hasAttribute("aria-describedby")).toBe(false);
  });

  it("keeps the layer readable while crossing the gap and moving over its children", () => {
    const { term, layer, tooltip } = setup();
    pointer(term, "pointerover", "");
    vi.advanceTimersByTime(100);
    const title = layer.querySelector("strong");
    expect.assert(title);
    pointer(term, "pointerout");
    vi.advanceTimersByTime(119);
    pointer(layer, "pointerover");
    pointer(layer, "pointerout", "mouse", title);
    vi.advanceTimersByTime(500);
    expect(tooltip.isOpen()).toBe(true);
    pointer(title, "pointerout");
    vi.advanceTimersByTime(120);
    expect(tooltip.isOpen()).toBe(false);
  });

  it("고정할 수 없는 용어 중 액션 버튼에만 긴 지연 시간을 적용한다", () => {
    const { dock, action, layer, tooltip } = setup();
    const street = document.createElement("span");
    street.dataset.term = "pair";
    street.dataset.termMode = "hover";
    dock.append(street);
    const handleAction = vi.fn<() => void>();
    action.addEventListener("click", handleAction);

    pointer(street, "pointerover");
    vi.advanceTimersByTime(99);
    expect(tooltip.isOpen()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(street.getAttribute("aria-describedby")).toBe(layer.id);
    street.click();
    expect(tooltip.isOpen()).toBe(false);

    pointer(action, "pointerover");
    vi.advanceTimersByTime(259);
    expect(tooltip.isOpen()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(action.getAttribute("aria-describedby")).toBe(layer.id);
    action.click();
    expect(tooltip.isOpen()).toBe(false);
    expect(handleAction).toHaveBeenCalledOnce();
  });

  it("waits longer for actions and lets the original click reach the button and table", () => {
    const { root, action, label, layer, tooltip } = setup({ actionHoverDelayMs: 320 });
    const handleAction = vi.fn<() => void>();
    const handleTable = vi.fn<() => void>();
    action.addEventListener("click", handleAction);
    root.addEventListener("click", handleTable);
    pointer(label, "pointerover");
    vi.advanceTimersByTime(319);
    expect(tooltip.isOpen()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(layer.textContent).toContain(fold.summary);
    expect(action.getAttribute("aria-describedby")).toBe(layer.id);
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    label.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
    expect(handleAction).toHaveBeenCalledOnce();
    expect(handleTable).toHaveBeenCalledOnce();
    expect(tooltip.isOpen()).toBe(false);
    expect(action.hasAttribute("aria-describedby")).toBe(false);
  });

  it("preserves pending action hover when the previous term's leave delay expires", () => {
    const { term, action, layer, tooltip } = setup();
    pointer(term, "pointerover");
    vi.advanceTimersByTime(100);
    expect(layer.textContent).toContain(pair.summary);
    pointer(term, "pointerout");
    pointer(action, "pointerover");
    vi.advanceTimersByTime(259);
    expect(tooltip.isOpen()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(tooltip.isOpen()).toBe(true);
    expect(layer.textContent).toContain(fold.summary);
    expect(layer.querySelector(".font-mono")).toBeNull();
  });

  it("ignores touch hover and pointer focus, then pins until a second tap or outside click", () => {
    const { term, action, layer, tooltip } = setup();
    pointer(term, "pointerover", "touch");
    vi.advanceTimersByTime(500);
    expect(tooltip.isOpen()).toBe(false);
    pointer(term, "pointerdown", "touch");
    term.focus();
    expect(tooltip.isOpen()).toBe(false);
    term.click();
    expect(term.getAttribute("aria-expanded")).toBe("true");
    term.blur();
    pointer(term, "pointerout");
    pointer(action, "pointerover");
    vi.advanceTimersByTime(500);
    layer.click();
    expect(tooltip.isOpen()).toBe(true);
    expect(term.getAttribute("aria-describedby")).toBe(layer.id);
    term.click();
    expect(tooltip.isOpen()).toBe(false);
    expect(term.hasAttribute("aria-expanded")).toBe(false);
    term.click();
    expect(tooltip.isOpen()).toBe(true);
    document.body.click();
    expect(tooltip.isOpen()).toBe(false);
  });

  it("consumes only the first Escape before the window shortcut for the rules dialog", () => {
    const { term, tooltip } = setup();
    const shortcut = vi.fn<() => void>();
    window.addEventListener("keydown", shortcut);
    onTestFinished(() => window.removeEventListener("keydown", shortcut));
    term.click();
    expect(escapeFrom(term).defaultPrevented).toBe(true);
    expect(tooltip.isOpen()).toBe(false);
    expect(shortcut).not.toHaveBeenCalled();
    expect(escapeFrom(term).defaultPrevented).toBe(false);
    expect(shortcut).toHaveBeenCalledOnce();
  });

  it("shows immediately on keyboard focus, hides on blur and skips pointer focus on actions", () => {
    const { term, action, tooltip } = setup();
    term.focus();
    expect(tooltip.isOpen()).toBe(true);
    term.blur();
    expect(tooltip.isOpen()).toBe(false);
    pointer(action, "pointerdown");
    action.focus();
    expect(tooltip.isOpen()).toBe(false);
    action.click();
    action.blur();
    action.focus();
    expect(tooltip.isOpen()).toBe(true);
    action.blur();
    expect(tooltip.isOpen()).toBe(false);
  });

  it("고정한 용어에서 Tab으로 이동하면 새 버튼에 설명을 연결한다", () => {
    const { term, action, layer, tooltip } = setup();
    term.setAttribute("aria-expanded", "false");
    pointer(term, "pointerdown");
    term.focus();
    pointer(term, "pointerup");
    term.click();
    expect(term.getAttribute("aria-expanded")).toBe("true");
    expect(term.getAttribute("aria-describedby")).toBe(layer.id);

    term.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    action.focus();
    expect(term.hasAttribute("aria-describedby")).toBe(false);
    expect(term.getAttribute("aria-expanded")).toBe("false");
    expect(action.getAttribute("aria-describedby")).toBe(layer.id);
    expect(action.hasAttribute("aria-expanded")).toBe(false);
    expect(layer.textContent).toContain(fold.summary);
    action.blur();
    expect(tooltip.isOpen()).toBe(false);
  });

  it("고정한 버튼에 다시 포커스해도 두 번째 탭으로 설명을 닫을 수 있다", () => {
    const { term, tooltip } = setup();
    term.click();
    pointer(term, "pointerdown", "touch");
    pointer(term, "pointerup", "touch");
    term.focus();
    expect(term.getAttribute("aria-expanded")).toBe("true");

    term.click();
    expect(tooltip.isOpen()).toBe(false);
  });

  it("다른 용어에서 포인터가 벗어나면 키보드 포커스가 남은 용어의 설명을 복원한다", () => {
    const { term, action, layer } = setup();
    term.setAttribute("aria-describedby", "hint");
    term.focus();
    expect(term.getAttribute("aria-describedby")).toBe(`hint ${layer.id}`);

    pointer(action, "pointerover");
    vi.advanceTimersByTime(260);
    expect(term.getAttribute("aria-describedby")).toBe("hint");
    expect(action.getAttribute("aria-describedby")).toBe(layer.id);

    pointer(action, "pointerout");
    vi.advanceTimersByTime(120);
    expect(document.activeElement).toBe(term);
    expect(action.hasAttribute("aria-describedby")).toBe(false);
    expect(term.getAttribute("aria-describedby")).toBe(`hint ${layer.id}`);
    expect(layer.textContent).toContain(pair.summary);
  });

  it("다른 용어에 마우스를 올린 동안 포커스가 사라지면 이전 설명을 복원하지 않는다", () => {
    const { term, action, layer, tooltip } = setup();
    term.focus();
    pointer(action, "pointerover");
    vi.advanceTimersByTime(260);
    term.blur();
    expect(action.getAttribute("aria-describedby")).toBe(layer.id);

    pointer(action, "pointerout");
    vi.advanceTimersByTime(120);
    expect(tooltip.isOpen()).toBe(false);
    expect(term.hasAttribute("aria-describedby")).toBe(false);
  });

  it("액션 버튼에 키보드 포커스를 두면 즉시 설명을 열고 Escape로 닫아도 포커스를 유지한다", () => {
    const { term, action, layer, tooltip } = setup();
    action.focus();
    expect(action.getAttribute("aria-describedby")).toBe(layer.id);
    expect(action.hasAttribute("aria-expanded")).toBe(false);
    expect(layer.textContent).toContain(fold.summary);

    pointer(term, "pointerover");
    vi.advanceTimersByTime(100);
    pointer(term, "pointerout");
    escapeFrom(action);
    vi.advanceTimersByTime(120);
    expect(tooltip.isOpen()).toBe(false);
    expect(document.activeElement).toBe(action);
    expect(action.hasAttribute("aria-describedby")).toBe(false);
  });

  it.each(["pointerup", "pointercancel"])("%s 이후의 포커스는 포인터 입력과 구분한다", (type) => {
    const { action, tooltip } = setup();
    pointer(action, "pointerdown");
    pointer(document.body, type);
    action.focus();
    expect(tooltip.isOpen()).toBe(true);
  });

  it("포인터를 오래 누른 채로 생긴 포커스에는 설명을 열지 않는다", () => {
    const { action, tooltip } = setup();
    pointer(action, "pointerdown");
    vi.advanceTimersByTime(1000);
    action.focus();
    expect(tooltip.isOpen()).toBe(false);
  });

  it("restores existing ARIA values and transfers a pin to a new passive term", () => {
    const { dock, term, layer, tooltip } = setup();
    term.setAttribute("aria-describedby", "hint");
    term.setAttribute("aria-expanded", "false");
    term.click();
    expect(term.getAttribute("aria-describedby")).toBe(`hint ${layer.id}`);
    const other = document.createElement("span");
    other.dataset.term = "fold";
    dock.append(other);
    other.click();
    expect(term.getAttribute("aria-describedby")).toBe("hint");
    expect(term.getAttribute("aria-expanded")).toBe("false");
    expect(other.getAttribute("aria-describedby")).toBe(layer.id);
    expect(other.hasAttribute("aria-expanded")).toBe(false);
    tooltip.hide();
    expect(other.hasAttribute("aria-describedby")).toBe(false);
  });

  it("drops detached, renamed and removed terms on sync and accepts replacement controls", () => {
    const { dock, term, tooltip, layer } = setup();
    term.click();
    tooltip.sync();
    expect(tooltip.isOpen()).toBe(true);
    const next = document.createElement("button");
    next.dataset.term = "pair";
    dock.replaceChildren(next);
    tooltip.sync();
    expect(layer.hidden).toBe(true);
    next.click();
    expect(tooltip.isOpen()).toBe(true);
    next.dataset.term = "fold";
    tooltip.sync();
    expect(tooltip.isOpen()).toBe(false);
    expect(next.hasAttribute("aria-expanded")).toBe(false);
    next.click();
    expect(tooltip.isOpen()).toBe(true);
    delete next.dataset.term;
    tooltip.sync();
    expect(tooltip.isOpen()).toBe(false);
    expect(next.hasAttribute("aria-describedby")).toBe(false);
  });

  it("reuses a single layer after replacing all root children and keeps table IDs distinct", () => {
    const { root, layer, term, tooltip } = setup();
    const other = setup();
    expect(other.layer.id).not.toBe(layer.id);
    term.click();
    const next = document.createElement("button");
    next.dataset.term = "fold";
    root.replaceChildren(next);
    tooltip.sync();
    expect(tooltip.isOpen()).toBe(false);
    expect(root.querySelectorAll('[role="tooltip"]')).toHaveLength(1);
    next.click();
    expect(next.getAttribute("aria-describedby")).toBe(layer.id);
    expect(layer.isConnected).toBe(true);
    expect(layer.textContent).toContain(fold.summary);
  });

  it("ignores unknown terms and cancels short, stale and explicitly dismissed hovers", () => {
    const { term, tooltip } = setup();
    term.dataset.term = "unknown";
    term.click();
    expect(tooltip.isOpen()).toBe(false);
    term.dataset.term = "pair";
    pointer(term, "pointerover");
    pointer(term, "pointerout");
    vi.advanceTimersByTime(100);
    expect(tooltip.isOpen()).toBe(false);
    pointer(term, "pointerover");
    tooltip.hide();
    vi.advanceTimersByTime(100);
    expect(tooltip.isOpen()).toBe(false);
    pointer(term, "pointerover");
    term.dataset.term = "fold";
    vi.advanceTimersByTime(100);
    expect(tooltip.isOpen()).toBe(false);
    pointer(term, "pointerover");
    term.remove();
    vi.advanceTimersByTime(100);
    expect(tooltip.isOpen()).toBe(false);
  });

  it("centers above, flips below and clamps to the viewport margins", () => {
    const { term, layer, tooltip } = setup();
    Object.defineProperties(layer, {
      offsetWidth: { value: 200 },
      offsetHeight: { value: 80 },
    });
    const bounds = vi.spyOn(term, "getBoundingClientRect");
    onTestFinished(() => bounds.mockRestore());
    bounds.mockReturnValue(new DOMRect(200, 150, 41, 20));
    term.click();
    expect(layer.style.left).toBe("121px");
    expect(layer.style.top).toBe("62px");
    tooltip.hide();
    bounds.mockReturnValue(new DOMRect(0, 4, 20, 20));
    term.click();
    expect(layer.style.left).toBe("8px");
    expect(layer.style.top).toBe("32px");
    tooltip.hide();
    bounds.mockReturnValue(new DOMRect(window.innerWidth - 20, 0, 20, window.innerHeight));
    term.click();
    expect(layer.style.left).toBe(`${window.innerWidth - 208}px`);
    expect(layer.style.top).toBe(`${window.innerHeight - 88}px`);
  });

  it("테이블 갱신 후에도 같은 용어가 남아 있으면 새 위치에 툴팁을 배치한다", () => {
    const { term, layer, tooltip } = setup();
    const bounds = vi.spyOn(term, "getBoundingClientRect");
    onTestFinished(() => bounds.mockRestore());
    bounds.mockReturnValue(new DOMRect(200, 150, 40, 20));
    term.click();
    const left = parseInt(layer.style.left, 10);

    bounds.mockReturnValue(new DOMRect(240, 150, 40, 20));
    tooltip.sync();
    expect(layer.style.left).toBe(`${left + 40}px`);
    expect(term.getAttribute("aria-expanded")).toBe("true");
  });

  it.each(["focus", "pinned"])(
    "%s 상태에서는 스크롤로 용어가 화면을 벗어날 때만 닫는다",
    (mode) => {
      const { dock, term, layer, tooltip } = setup();
      const bounds = vi.spyOn(term, "getBoundingClientRect");
      onTestFinished(() => bounds.mockRestore());
      bounds.mockReturnValue(new DOMRect(200, 150, 40, 20));

      if (mode === "focus") {
        term.focus();
      } else {
        term.click();
      }

      const top = parseInt(layer.style.top, 10);
      bounds.mockReturnValue(new DOMRect(200, 180, 40, 20));
      dock.dispatchEvent(new Event("scroll"));
      expect(tooltip.isOpen()).toBe(true);
      expect(layer.style.top).toBe(`${top + 30}px`);
      expect(term.getAttribute("aria-describedby")).toBe(layer.id);

      bounds.mockReturnValue(new DOMRect(200, -20, 40, 20));
      window.dispatchEvent(new Event("scroll"));
      expect(tooltip.isOpen()).toBe(false);
      expect(term.hasAttribute("aria-describedby")).toBe(false);
      expect(term.hasAttribute("aria-expanded")).toBe(false);
    },
  );

  it("호버로 연 툴팁은 외부를 스크롤하면 닫고 창 크기가 바뀌면 고정한 툴팁도 닫는다", () => {
    const { dock, term, layer, tooltip } = setup();
    pointer(term, "pointerover");
    vi.advanceTimersByTime(100);
    layer.dispatchEvent(new Event("scroll"));
    expect(tooltip.isOpen()).toBe(true);
    dock.dispatchEvent(new Event("scroll"));
    expect(tooltip.isOpen()).toBe(false);
    term.click();
    window.dispatchEvent(new Event("resize"));
    expect(tooltip.isOpen()).toBe(false);
  });

  it("removes the layer and cancels both pending transitions and future input on disposal", () => {
    const { term, action, layer, tooltip } = setup();
    pointer(term, "pointerover");
    vi.advanceTimersByTime(100);
    pointer(term, "pointerout");
    pointer(action, "pointerover");
    tooltip.dispose();
    tooltip.sync();
    expect(vi.getTimerCount()).toBe(0);
    expect(layer.isConnected).toBe(false);
    expect(term.hasAttribute("aria-describedby")).toBe(false);
    term.focus();
    term.click();
    pointer(action, "pointerover");
    vi.advanceTimersByTime(500);
    expect(tooltip.isOpen()).toBe(false);
    expect(term.hasAttribute("aria-expanded")).toBe(false);
    expect(escapeFrom(term).defaultPrevented).toBe(false);
  });
});
