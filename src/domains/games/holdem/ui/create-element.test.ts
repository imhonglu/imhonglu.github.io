// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { createElement } from "./create-element.ts";

describe("createElement", () => {
  it("creates the requested tag with classes, plain text and a prefixed test ID", () => {
    const button = createElement("button", "rounded-md border", "Call <b>10</b>", "call");

    expect(button.tagName).toBe("BUTTON");
    expect(button.className).toBe("rounded-md border");
    expect(button.textContent).toBe("Call <b>10</b>");
    expect(button.getAttribute("data-testid")).toBe("holdem-call");
  });

  it("leaves the element empty and omits the test ID by default", () => {
    const stack = createElement("strong", "holdem-stack");

    expect(stack.tagName).toBe("STRONG");
    expect(stack.textContent).toBe("");
    expect(stack.hasAttribute("data-testid")).toBe(false);
  });
});
