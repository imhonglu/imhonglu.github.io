// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import type { Suit } from "../types/card.ts";
import { createCardElement } from "./create-card-element.ts";

const suits = [
  { suit: "hearts", isRed: true },
  { suit: "diamonds", isRed: true },
  { suit: "spades", isRed: false },
  { suit: "clubs", isRed: false },
] satisfies { suit: Suit; isRed: boolean }[];

describe("createCardElement", () => {
  it("exposes only an opaque back for a hidden card", () => {
    const card = createCardElement(null);

    expect(card.classList.contains("holdem-card--back")).toBe(true);
    expect(card.getAttribute("role")).toBe("img");
    expect(card.getAttribute("aria-label")).toBe("Face down");
    expect(card.querySelector("svg")).toBeNull();
    expect(card.textContent).toBe("");
  });

  it.each(suits)("renders the winning compact ace of $suit", ({ suit, isRed }) => {
    const card = createCardElement({ rank: 14, suit }, { isWinner: true, isCompact: true });

    expect(card.classList.contains("holdem-card--red")).toBe(isRed);
    expect(card.classList.contains("holdem-card--winner")).toBe(true);
    expect(card.classList.contains("holdem-card--compact")).toBe(true);
    expect(card.classList.contains("holdem-card--back")).toBe(false);
    expect(card.getAttribute("aria-label")).toBe(`A of ${suit}`);
    expect(card.textContent).toBe("A");
    expect(card.querySelector("svg > path")?.getAttribute("d")).toMatch(/^M.+Z$/u);
  });

  it("leaves a normal face at full size without a winner highlight", () => {
    const card = createCardElement({ rank: 10, suit: "clubs" });

    expect(card.classList.contains("holdem-card")).toBe(true);
    expect(card.classList.contains("holdem-card--compact")).toBe(false);
    expect(card.classList.contains("holdem-card--back")).toBe(false);
    expect(card.classList.contains("holdem-card--red")).toBe(false);
    expect(card.classList.contains("holdem-card--winner")).toBe(false);
    expect(card.getAttribute("aria-label")).toBe("10 of clubs");
  });
});
