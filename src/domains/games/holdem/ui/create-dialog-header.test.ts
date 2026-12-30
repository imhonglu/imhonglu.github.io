// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { APP_ICON_PATHS } from "../../../../catalog/app-icon-paths.ts";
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
    expect(closeButton.type).toBe("button");
    expect(closeButton.getAttribute("data-testid")).toBe("holdem-rules-close");

    closeButton.click();
    expect(onClose).toHaveBeenCalledExactlyOnceWith();

    controller.abort();
    closeButton.click();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("keeps the close icon when the accessible name and tooltip change", () => {
    const { closeButton, setCloseLabel } = createDialogHeader({
      ...labels,
      onClose: vi.fn<() => void>(),
    });
    const icon = closeButton.querySelector("svg");

    expect(closeButton.classList).toContain("size-11");
    expect(closeButton.classList).toContain("min-h-[44px]");
    expect(closeButton.classList).toContain("min-w-[44px]");
    expect(closeButton.classList).toContain("shrink-0");
    expect(closeButton.textContent).toBe("");
    expect(closeButton.getAttribute("aria-label")).toBe(labels.closeLabel);
    expect(closeButton.title).toBe(labels.closeLabel);
    expect(icon).toBeInstanceOf(SVGSVGElement);
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
    expect(icon?.getAttribute("focusable")).toBe("false");
    expect(icon?.getAttribute("width")).toBe("20");
    expect(icon?.getAttribute("height")).toBe("20");
    expect(icon?.getAttribute("fill")).toBe("currentColor");
    expect(icon?.querySelectorAll("path")).toHaveLength(1);
    expect(icon?.querySelector("path")?.getAttribute("d")).toBe(APP_ICON_PATHS.close);

    setCloseLabel("닫기");

    expect(closeButton.getAttribute("aria-label")).toBe("닫기");
    expect(closeButton.title).toBe("닫기");
    expect(closeButton.querySelector("svg")).toBe(icon);
    expect(closeButton.textContent).toBe("");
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
