// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { createDialogHeader } from "./create-dialog-header.ts";

const labels = {
  titleId: "holdem-rules-title",
  closeLabel: "Close",
  closeTestId: "rules-close",
};

describe("createDialogHeader", () => {
  it("places the heading before the close button and stops handling clicks after abort", () => {
    const controller = new AbortController();
    onTestFinished(() => controller.abort());
    const onClose = vi.fn<() => void>();
    const { element, title, closeButton } = createDialogHeader({
      ...labels,
      titleText: "Rules",
      onClose,
      signal: controller.signal,
    });

    expect(element.localName).toBe("header");
    expect(element.className).toBe("flex items-center justify-between gap-2");
    expect(element.firstElementChild).toBe(title);
    expect(title.nextElementSibling).toBe(closeButton);
    expect(title.localName).toBe("h2");
    expect(title.id).toBe(labels.titleId);
    expect(title.textContent).toBe("Rules");
    expect(title.classList).toContain("text-xl");
    expect(title.classList).toContain("font-semibold");
    expect(closeButton.classList).toContain("min-h-[44px]");
    expect(closeButton.classList).toContain("px-3");
    expect(closeButton.classList).not.toContain("px-3.5");
    expect(closeButton.type).toBe("button");
    expect(closeButton.textContent).toBe(labels.closeLabel);
    expect(closeButton.getAttribute("data-testid")).toBe("holdem-rules-close");

    closeButton.click();
    expect(onClose).toHaveBeenCalledExactlyOnceWith();

    controller.abort();
    closeButton.click();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("extends the header and title classes without requiring initial title text", () => {
    const { element, title } = createDialogHeader({
      ...labels,
      className: "border-b border-line",
      titleClassName: "min-w-0",
      onClose: vi.fn<() => void>(),
    });

    expect(element.className).toBe("flex items-center justify-between gap-2 border-b border-line");
    expect(title.classList).toContain("min-w-0");
    expect(title.classList).toContain("text-xl");
    expect(title.classList).toContain("font-semibold");
    expect(title.textContent).toBe("");
  });
});
