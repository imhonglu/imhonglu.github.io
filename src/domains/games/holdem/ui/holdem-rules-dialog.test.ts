// @vitest-environment happy-dom
// cspell:words haspopup labelledby
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { getHoldemLabels } from "./get-holdem-labels.ts";
import { HoldemRulesDialog } from "./holdem-rules-dialog.ts";

const en = getHoldemLabels("en");
const ko = getHoldemLabels("ko");

/** 실제 포커스 이동을 확인할 수 있게 규칙 버튼과 가이드를 문서에 연결합니다. */
function mountDialog() {
  const onOpen = vi.fn<() => void>();
  const dialog = new HoldemRulesDialog({ labels: en, onOpen });
  onTestFinished(() => dialog.dispose());
  const { toggleButton, backdrop } = dialog;
  document.body.append(toggleButton, backdrop);

  function element(selector: string) {
    const node = backdrop.querySelector<HTMLElement>(selector);
    expect.assert(node);

    return node;
  }

  return { dialog, toggleButton, backdrop, onOpen, element };
}

function press(key: string, options: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key, cancelable: true, ...options });
  window.dispatchEvent(event);

  return event.defaultPrevented;
}

describe("HoldemRulesDialog", () => {
  it("opens from the toolbar and restores focus on close or toggle", () => {
    const { dialog, toggleButton, backdrop, onOpen, element } = mountDialog();
    expect(dialog.isOpen()).toBe(false);
    expect(
      toggleButton.matches(
        'button.holdem-rules-toggle.rounded-lg[data-testid="holdem-rules-toggle"]',
      ),
    ).toBe(true);
    expect(toggleButton.type).toBe("button");
    expect(toggleButton.classList).toContain("min-h-[44px]");
    expect(toggleButton.classList).toContain("aria-expanded:border-ink");
    expect(toggleButton.classList).toContain("size-11");
    expect(toggleButton.classList).toContain("p-0");
    const svg = toggleButton.querySelector(".holdem-rules-icon svg");
    expect.assert(svg);
    expect(svg.parentElement?.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    expect(svg.getAttribute("width")).toBe("16");
    expect(svg.getAttribute("height")).toBe("16");
    const path = svg.querySelector("path");
    expect.assert(path);
    expect(path.getAttribute("d")).toBe("M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01");
    expect(path.getAttribute("fill")).toBe("none");
    expect(path.getAttribute("stroke")).toBe("currentColor");
    expect(path.getAttribute("stroke-width")).toBe("2");
    expect(path.getAttribute("stroke-linecap")).toBe("round");
    expect(path.getAttribute("stroke-linejoin")).toBe("round");
    expect(toggleButton.querySelector(".holdem-rules-label")?.classList).toContain("sr-only");
    expect(toggleButton.textContent).toBe(en.rules.toggle);
    expect(toggleButton.title).toBe(en.rules.toggle);
    expect(toggleButton.getAttribute("aria-label")).toBe(en.rules.toggle);
    expect(toggleButton.getAttribute("aria-haspopup")).toBe("dialog");
    expect(toggleButton.getAttribute("aria-expanded")).toBe("false");
    expect(backdrop.matches('.holdem-dialog-backdrop[data-testid="holdem-dialog-backdrop"]')).toBe(
      true,
    );

    toggleButton.click();
    expect(onOpen).toHaveBeenCalledOnce();
    expect(dialog.isOpen()).toBe(true);
    expect(toggleButton.getAttribute("aria-expanded")).toBe("true");
    expect(
      element('[data-testid="holdem-rules-dialog"]').matches(
        '.holdem-rules-dialog.rounded-2xl[role="dialog"][aria-modal="true"]',
      ),
    ).toBe(true);
    const close = element('[data-testid="holdem-rules-close"]');
    expect(close.classList).toContain("size-11");
    expect(close.getAttribute("aria-label")).toBe(en.rules.close);
    expect(close.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(document.activeElement).toBe(close);
    close.click();
    expect(backdrop.childElementCount).toBe(0);
    expect(toggleButton.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggleButton);

    dialog.toggle(true);
    close.click();
    expect(dialog.isOpen()).toBe(true);
    dialog.toggle();
    expect(dialog.isOpen()).toBe(false);
    expect(document.activeElement).toBe(toggleButton);
  });

  it("keeps the selected tab and focused role across locale changes and retires old controls", () => {
    const { dialog, toggleButton, element } = mountDialog();
    dialog.setLocale(ko);
    expect(dialog.isOpen()).toBe(false);
    expect(toggleButton.textContent).toBe(ko.rules.toggle);
    expect(toggleButton.querySelector(".holdem-rules-label")?.textContent).toBe(ko.rules.toggle);
    expect(toggleButton.getAttribute("aria-label")).toBe(ko.rules.toggle);
    expect(toggleButton.title).toBe(ko.rules.toggle);
    dialog.toggle(true);
    expect(element("h2").textContent).toBe(ko.rules.title);
    const hands = '[data-testid="holdem-rules-tab-hands"]';
    const oldClose = element('[data-testid="holdem-rules-close"]');
    expect(oldClose.getAttribute("aria-label")).toBe(ko.rules.close);
    expect(document.activeElement).toBe(oldClose);
    element(hands).click();
    element(hands).focus();

    dialog.setLocale(en);
    oldClose.click();
    expect(element('[data-testid="holdem-rules-close"]').getAttribute("aria-label")).toBe(
      en.rules.close,
    );
    expect(element(hands).textContent).toBe(en.rules.tabs.hands);
    expect(element(hands).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(element(hands));

    const panel = '[role="tabpanel"]';
    element(panel).focus();
    dialog.setLocale(ko);
    expect(document.activeElement).toBe(element(panel));
    expect(element(hands).getAttribute("aria-selected")).toBe("true");
    expect(element(panel).getAttribute("aria-labelledby")).toBe(element(hands).id);
    expect(press("Escape")).toBe(true);
    expect(document.activeElement).toBe(toggleButton);
  });

  it("wraps focus at both ends and leaves interior Tab presses alone", () => {
    const { dialog, element } = mountDialog();
    dialog.toggle(true);
    const close = element('[data-testid="holdem-rules-close"]');
    expect(document.activeElement).toBe(close);
    expect(press("Tab")).toBe(false);
    expect(press("Tab", { shiftKey: true })).toBe(true);
    expect(document.activeElement).toBe(element('[role="tabpanel"]'));
    expect(press("Tab")).toBe(true);
    expect(document.activeElement).toBe(close);

    element('[role="tab"][aria-selected="true"]').focus();
    expect(press("Tab")).toBe(false);
    expect(press("Tab", { shiftKey: true })).toBe(false);
  });

  it("wraps focus in both directions on repeated Tab and ignores repeated Escape", () => {
    const { dialog, element } = mountDialog();
    dialog.toggle(true);
    const close = element('[data-testid="holdem-rules-close"]');
    const panel = element('[role="tabpanel"]');
    panel.focus();
    expect(document.activeElement).toBe(panel);

    expect(press("Tab", { repeat: true })).toBe(true);
    expect(document.activeElement).toBe(close);
    expect(press("Tab", { repeat: true, shiftKey: true })).toBe(true);
    expect(document.activeElement).toBe(panel);

    expect(press("Escape", { repeat: true })).toBe(false);
    expect(dialog.isOpen()).toBe(true);
    expect(document.activeElement).toBe(panel);
  });

  it.each([{ isComposing: true }, { keyCode: 229 }])(
    "keeps the dialog open and focused on IME Escape with %o",
    (options) => {
      const { dialog, element } = mountDialog();
      dialog.toggle(true);
      const close = element('[data-testid="holdem-rules-close"]');

      expect(press("Escape", options)).toBe(false);
      expect(dialog.isOpen()).toBe(true);
      expect(document.activeElement).toBe(close);
    },
  );

  it("dismisses only on a direct backdrop click or an unmodified Escape", () => {
    const { dialog, backdrop, toggleButton, element } = mountDialog();
    dialog.toggle(true);
    element("h2").click();
    expect(dialog.isOpen()).toBe(true);
    expect(press("Escape", { ctrlKey: true })).toBe(false);
    expect(dialog.isOpen()).toBe(true);
    backdrop.click();
    expect(dialog.isOpen()).toBe(false);
    expect(document.activeElement).toBe(toggleButton);
    expect(press("Escape")).toBe(false);

    toggleButton.click();
    expect(press("Escape")).toBe(true);
    expect(dialog.isOpen()).toBe(false);
    expect(document.activeElement).toBe(toggleButton);
  });

  it("retires window, backdrop, toggle and guide listeners on disposal", () => {
    const { dialog, toggleButton, backdrop, element, onOpen } = mountDialog();
    toggleButton.click();
    const hands = element('[data-testid="holdem-rules-tab-hands"]');
    dialog.dispose();

    expect(press("Escape")).toBe(false);
    hands.click();
    expect(hands.getAttribute("aria-selected")).toBe("false");
    toggleButton.click();
    backdrop.click();
    dialog.toggle(true);
    expect(onOpen).toHaveBeenCalledOnce();
    expect(backdrop.childElementCount).toBe(0);
    expect(toggleButton.isConnected).toBe(false);
    expect(backdrop.isConnected).toBe(false);
  });
});
