// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { createTermButton } from "./create-term-button.ts";

describe("createTermButton", () => {
  it("용어 키와 표시 문구를 지정하고 설명이 닫힌 버튼을 만든다", () => {
    const button = createTermButton("table:pot", "holdem-pot font-bold", "Pot 240", "pot");

    expect(button.type).toBe("button");
    expect(button.getAttribute("data-term")).toBe("table:pot");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("data-testid")).toBe("holdem-pot");
    expect(button.textContent).toBe("Pot 240");
    expect(button.className).toBe("holdem-pot font-bold");
  });

  it("문구와 테스트 ID를 생략하면 빈 버튼에 테스트 ID를 추가하지 않는다", () => {
    const button = createTermButton("table:blinds", "holdem-blinds");

    expect(button.textContent).toBe("");
    expect(button.hasAttribute("data-testid")).toBe(false);
  });
});
