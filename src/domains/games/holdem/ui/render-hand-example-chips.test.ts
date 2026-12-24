// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { renderHandExampleChips } from "./render-hand-example-chips.ts";

/** 네 가지 무늬가 모두 있고 강조한 카드와 나머지 카드에 빨간 무늬가 하나씩 있는 예시입니다. */
const pair = { cards: "A♠ A♥ K♦ 8♣ 3♠", coreCount: 2 };

describe("renderHandExampleChips", () => {
  it("카드 5장을 입력 순서대로 영문 칩에 표시한다", () => {
    const chips = renderHandExampleChips(pair);
    const cards = chips.querySelectorAll('span[lang="en"]');

    expect(chips.matches("div.flex.flex-wrap.gap-1")).toBe(true);
    expect(chips.children).toHaveLength(5);
    expect(Array.from(cards, (chip) => chip.textContent)).toEqual(["A♠", "A♥", "K♦", "8♣", "3♠"]);
  });

  it.each([0, 2, 4, 5])("앞에서부터 %i장만 강조한다", (coreCount) => {
    const chips = renderHandExampleChips({ cards: pair.cards, coreCount });
    const cards = Array.from(chips.children);
    const core = chips.querySelectorAll(".border-caution.bg-caution-surface");
    const rest = chips.querySelectorAll(".border-line.bg-canvas");

    expect(Array.from(core)).toEqual(cards.slice(0, coreCount));
    expect(Array.from(rest)).toEqual(cards.slice(coreCount));

    for (const chip of core) {
      expect(chip.classList).toContain("dark:bg-canvas");
      expect(chip.classList).toContain("dark:ring-1");
      expect(chip.classList).toContain("dark:ring-caution/50");
    }
  });

  it("하트와 다이아몬드는 빨간색으로, 스페이드와 클럽은 기본 글자색으로 표시한다", () => {
    const chips = renderHandExampleChips(pair);
    const red = chips.querySelectorAll(".text-danger");
    const black = chips.querySelectorAll(".text-ink");

    expect(Array.from(red, (chip) => chip.textContent)).toEqual(["A♥", "K♦"]);
    expect(Array.from(black, (chip) => chip.textContent)).toEqual(["A♠", "8♣", "3♠"]);
  });

  it("기본 세로 여백을 지정한 값으로 바꾸고 컨테이너에 클래스를 추가한다", () => {
    const defaults = renderHandExampleChips(pair);
    const custom = renderHandExampleChips({
      ...pair,
      containerClasses: "mt-2 justify-center",
      chipPaddingClasses: "py-1",
    });

    expect(defaults.children).toHaveLength(5);
    expect(custom.matches("div.flex.flex-wrap.gap-1.mt-2.justify-center")).toBe(true);
    expect(custom.children).toHaveLength(5);

    for (const chip of defaults.children) {
      expect(chip.classList).toContain("py-0.5");
    }

    for (const chip of custom.children) {
      expect(chip.classList).toContain("py-1");
      expect(chip.classList).not.toContain("py-0.5");
    }
  });
});
