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
    expect(card.childElementCount).toBe(0);
    expect(card.querySelector("svg")).toBeNull();
    expect(card.textContent).toBe("");
  });

  it.each(suits)("renders the winning compact ace of $suit", ({ suit, isRed }) => {
    const card = createCardElement({ rank: 14, suit }, { isWinner: true, isCompact: true });

    expect(card.classList.contains("holdem-card--red")).toBe(isRed);
    expect(card.classList).toContain(isRed ? "text-suit-red" : "text-[#14171f]");
    expect(card.classList).toContain("font-bold");
    expect(card.classList).not.toContain("font-[750]");
    expect(card.classList).toContain("leading-[1.1]");
    expect(card.classList).toContain("max-sm:text-xs");
    expect(card.className).not.toMatch(/text-\[[\d.]+(?:rem|px)\]/u);
    expect(card.classList).toContain("border-positive");
    expect(card.classList.contains("holdem-card--winner")).toBe(true);
    expect(card.classList.contains("holdem-card--compact")).toBe(true);
    expect(card.classList.contains("holdem-card--back")).toBe(false);
    expect(card.getAttribute("aria-label")).toBe(`A of ${suit}`);
    expect(card.textContent).toBe("A");
    const path = card.querySelector("svg > path");
    expect(path?.getAttribute("d")).toMatch(/^M.+Z$/u);
    expect(path?.getAttribute("fill")).toBe("currentColor");
    expect(path?.getAttribute("stroke")).toBeNull();
    expect(path?.getAttribute("stroke-width")).toBeNull();
    expect(path?.getAttribute("stroke-linejoin")).toBeNull();
  });

  it("deals a hidden card without revealing its face", () => {
    const card = createCardElement(null, { isDealt: true });

    expect(card.childElementCount).toBe(0);
    expect(card.classList).toContain("holdem-card--dealt");
    expect(card.classList).toContain(
      "motion-safe:animate-[holdem-card-deal_var(--duration-slow)_var(--ease-out)_var(--deal-delay,0ms)_both]",
    );
  });

  it("combines the deal and lift on a newly dealt winner", () => {
    const card = createCardElement({ rank: 14, suit: "clubs" }, { isDealt: true, isWinner: true });

    expect(card.classList).toContain("holdem-card--dealt");
    expect(card.classList).toContain("holdem-card--winner");
    expect(card.classList).toContain(
      "motion-safe:[animation:holdem-card-deal_var(--duration-slow)_var(--ease-out)_var(--deal-delay,0ms)_both,holdem-winner-lift_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    );
  });

  it("lifts an existing winner without dealing it again", () => {
    const card = createCardElement({ rank: 14, suit: "clubs" }, { isWinner: true });

    expect(card.classList).not.toContain("holdem-card--dealt");
    expect(card.classList).toContain(
      "motion-safe:animate-[holdem-winner-lift_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    );
  });

  it("highlights a hinted face without lifting it", () => {
    const card = createCardElement({ rank: 10, suit: "clubs" }, { isHinted: true });

    expect(card.classList).toContain("holdem-card--hinted");
    expect(card.classList).toContain("border-caution");
    expect(card.classList).toContain("shadow-[0_0_0_2px_var(--caution),var(--card-shadow)]");
    expect(card.classList).not.toContain("shadow-card");
    expect(card.classList).not.toContain("holdem-card--winner");
    expect(card.classList).not.toContain("border-positive");
    expect(card.classList).not.toContain("-translate-y-[6px]");
    expect(card.className).not.toContain("holdem-winner-lift");
  });

  it("prioritizes the winner lift when a face is also hinted", () => {
    const card = createCardElement({ rank: 10, suit: "clubs" }, { isWinner: true, isHinted: true });

    expect(card.classList).toContain("holdem-card--winner");
    expect(card.classList).toContain("-translate-y-[6px]");
    expect(card.classList).toContain("border-positive");
    expect(card.classList).toContain(
      "shadow-[0_0_0_2px_var(--positive),0_8px_18px_rgb(0_0_0/16%)]",
    );
    expect(card.classList).not.toContain("holdem-card--hinted");
    expect(card.className).not.toContain("caution");
  });

  it("ignores hints on a hidden card", () => {
    const card = createCardElement(null, { isHinted: true });

    expect(card.classList).toContain("holdem-card--back");
    expect(card.classList).not.toContain("holdem-card--hinted");
    expect(card.className).not.toContain("caution");
  });

  it("leaves a normal face at full size without a winner highlight", () => {
    const card = createCardElement({ rank: 10, suit: "clubs" });

    expect(card.classList.contains("holdem-card")).toBe(true);
    expect(card.classList.contains("holdem-card--compact")).toBe(false);
    expect(card.classList.contains("holdem-card--back")).toBe(false);
    expect(card.classList.contains("holdem-card--red")).toBe(false);
    expect(card.classList.contains("holdem-card--winner")).toBe(false);
    expect(card.classList).not.toContain("holdem-card--hinted");
    expect(card.classList).toContain("border-[#14171f]/16");
    expect(card.classList).toContain("shadow-card");
    expect(card.getAttribute("aria-label")).toBe("10 of clubs");
  });
});
