// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { createHoldemButton } from "./create-holdem-button.ts";

describe("createHoldemButton", () => {
  it("creates a non-submit button and stops handling clicks after abort", () => {
    const controller = new AbortController();
    onTestFinished(() => controller.abort());
    const onClick = vi.fn<() => void>();
    const button = createHoldemButton({
      className: "holdem-call rounded-md",
      label: "Call 20",
      testId: "call",
      onClick,
      signal: controller.signal,
    });

    expect(button.type).toBe("button");
    expect(button.className).toBe("holdem-call rounded-md");
    expect(button.textContent).toBe("Call 20");
    expect(button.getAttribute("data-testid")).toBe("holdem-call");
    button.click();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenLastCalledWith();

    controller.abort();
    button.click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("handles clicks without a signal or test ID", () => {
    const onClick = vi.fn<() => void>();
    const button = createHoldemButton({ className: "rounded-md", label: "Check", onClick });

    button.click();

    expect(button.hasAttribute("data-testid")).toBe(false);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
