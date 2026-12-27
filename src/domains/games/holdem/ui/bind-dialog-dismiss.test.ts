// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { bindDialogDismiss, type BindDialogDismissOptions } from "./bind-dialog-dismiss.ts";

/** 테스트마다 독립된 배경을 만들고 종료 시 창의 키보드 리스너를 해제합니다. */
function setup(
  options: Pick<BindDialogDismissOptions, "canDismissEscape" | "canDismissBackdrop"> = {},
) {
  const controller = new AbortController();
  onTestFinished(() => controller.abort());
  const backdrop = document.createElement("div");
  const onDismiss = vi.fn<BindDialogDismissOptions["onDismiss"]>();
  bindDialogDismiss({ backdrop, signal: controller.signal, onDismiss, ...options });

  return { backdrop, controller, onDismiss };
}

function pressEscape(options: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key: "Escape", cancelable: true, ...options });
  window.dispatchEvent(event);

  return event;
}

describe("bindDialogDismiss", () => {
  it("prevents the default action when handling Escape", () => {
    const { onDismiss } = setup();

    expect(pressEscape().defaultPrevented).toBe(true);
    expect(onDismiss).toHaveBeenCalledExactlyOnceWith("escape");
  });

  it("ignores Escape already handled by another listener", () => {
    const { onDismiss } = setup();
    const event = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    event.preventDefault();
    window.dispatchEvent(event);

    expect(onDismiss).not.toHaveBeenCalled();
  });

  it.each([
    { isComposing: true },
    { keyCode: 229 },
    { ctrlKey: true },
    { metaKey: true },
    { altKey: true },
    { repeat: true },
    { key: "Enter" },
  ])("ignores keydown with %o", (options) => {
    const { onDismiss } = setup();

    expect(pressEscape(options).defaultPrevented).toBe(false);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("leaves Escape available to another dialog when dismissal is blocked", () => {
    const { onDismiss } = setup({ canDismissEscape: () => false });

    expect(pressEscape().defaultPrevented).toBe(false);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("dismisses only on a direct backdrop click", () => {
    const { backdrop, onDismiss } = setup();
    const child = document.createElement("section");
    backdrop.append(child);

    child.click();
    expect(onDismiss).not.toHaveBeenCalled();

    backdrop.click();
    expect(onDismiss).toHaveBeenCalledExactlyOnceWith("backdrop");
  });

  it("ignores a backdrop click after a pointer press on a child", () => {
    const { backdrop, onDismiss } = setup();
    const child = document.createElement("section");
    backdrop.append(child);

    child.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    backdrop.click();
    expect(onDismiss).not.toHaveBeenCalled();

    backdrop.click();
    expect(onDismiss).toHaveBeenCalledExactlyOnceWith("backdrop");
  });

  it("dismisses when the pointer press and click both target the backdrop", () => {
    const { backdrop, onDismiss } = setup();

    backdrop.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    backdrop.click();
    expect(onDismiss).toHaveBeenCalledExactlyOnceWith("backdrop");
  });

  it("ignores direct clicks when backdrop dismissal is blocked", () => {
    const { backdrop, onDismiss } = setup({ canDismissBackdrop: () => false });

    backdrop.click();
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("ignores both inputs after abort", () => {
    const { controller, backdrop, onDismiss } = setup();
    controller.abort();

    expect(pressEscape().defaultPrevented).toBe(false);
    backdrop.click();
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
