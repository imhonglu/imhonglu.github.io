// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import type { Suit } from "../constants/cards.ts";
import type { CreateCardElementOptions } from "./create-card-element.ts";
import { createCardElement } from "./create-card-element.ts";

const suits = [
  { suit: "hearts", isRed: true },
  { suit: "diamonds", isRed: true },
  { suit: "spades", isRed: false },
  { suit: "clubs", isRed: false },
] satisfies { suit: Suit; isRed: boolean }[];

const hiddenCardOptions = [
  {},
  { presentation: "deal" },
  { presentation: "reveal" },
  { presentation: "hint" },
  { presentation: "deal", isWinner: true },
  { presentation: "reveal", isWinner: true },
  { presentation: "hint", isWinner: true },
] satisfies CreateCardElementOptions[];

/** 패배 카드의 즉시 탈색은 모션 감소 설정에서만 허용합니다. */
function expectLosingCardStyles(card: HTMLElement) {
  const animations = Array.from(card.classList).filter((name) =>
    name.startsWith("motion-safe:animate-"),
  );

  expect(card.classList).toContain("holdem-card--loser");
  expect(card.classList).toContain("motion-reduce:opacity-55");
  expect(card.classList).toContain("motion-reduce:grayscale-[45%]");
  expect(card.classList).not.toContain("opacity-55");
  expect(card.classList).not.toContain("grayscale-[45%]");

  return animations;
}

describe("createCardElement", () => {
  it.each(hiddenCardOptions)("shows only an opaque back with %j", (options) => {
    const card = createCardElement(null, options);

    expect(card.classList).toContain("holdem-card--back");
    expect(card.classList).toContain("shadow-card");
    expect(card.className).not.toContain("[box-shadow:");
    expect(card.classList).not.toContain("holdem-card--winner");
    expect(card.classList).not.toContain("holdem-card--reveal");
    expect(card.classList).not.toContain("holdem-card--hinted");
    expect(card.className).not.toContain("caution");
    expect(card.getAttribute("role")).toBe("img");
    expect(card.getAttribute("aria-label")).toBe("Face down");
    expect(card.childElementCount).toBe(0);
    expect(card.querySelector("svg")).toBeNull();
    expect(card.textContent).toBe("");
  });

  it.each(suits)("renders the winning compact ace of $suit", ({ suit, isRed }) => {
    const card = createCardElement({ rank: 14, suit }, { isWinner: true, isCompact: true });
    const path = card.querySelector("svg > path");

    expect(card.classList.contains("holdem-card--red")).toBe(isRed);
    expect(card.classList).toContain(isRed ? "text-suit-red" : "text-[#14171f]");
    expect(card.classList).toContain("aspect-5/7");
    expect(card.classList).toContain("rounded-md");
    expect(card.classList).toContain("bg-white");
    expect(card.classList).toContain("dark:bg-[#f4f5f7]");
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
    expect(card.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(path?.getAttribute("d")).toMatch(/^M.+Z$/u);
    expect(path?.getAttribute("fill")).toBe("currentColor");
    expect(path?.getAttribute("stroke")).toBeNull();
    expect(path?.getAttribute("stroke-width")).toBeNull();
    expect(path?.getAttribute("stroke-linejoin")).toBeNull();
  });

  it("deals a hidden card without revealing its face", () => {
    const card = createCardElement(null, { presentation: "deal" });

    expect(card.childElementCount).toBe(0);
    expect(card.classList).toContain("holdem-card--dealt");
    expect(card.classList).toContain(
      "motion-safe:animate-[holdem-card-deal_var(--duration-slow)_var(--ease-out)_var(--deal-delay,0ms)_both]",
    );
  });

  it("combines the deal and lift on a newly dealt winner", () => {
    const card = createCardElement(
      { rank: 14, suit: "clubs" },
      { presentation: "deal", isWinner: true },
    );

    expect(card.classList).toContain("holdem-card--dealt");
    expect(card.classList).not.toContain("holdem-card--reveal");
    expect(card.classList).toContain("holdem-card--winner");
    expect(card.classList).toContain("-translate-y-[6px]");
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

  it("lifts a hint in amber by default", () => {
    const card = createCardElement({ rank: 10, suit: "clubs" }, { presentation: "hint" });

    expect(card.classList).toContain("holdem-card--hinted");
    expect(card.classList).toContain("border-caution");
    expect(card.classList).toContain("shadow-card");
    expect(card.classList).toContain("ring-2");
    expect(card.classList).toContain("ring-caution");
    expect(card.classList).toContain("-translate-y-[3px]");
    expect(card.className).not.toContain("shadow-[");
    expect(card.classList).not.toContain("holdem-card--winner");
    expect(card.classList).not.toContain("border-positive");
    expect(card.classList).not.toContain("-translate-y-[6px]");
    expect(card.className).not.toContain("holdem-winner-lift");
  });

  it.each([
    { hintTier: 0, color: "caution", lift: "-translate-y-[3px]" },
    { hintTier: 1, color: "caution", lift: "-translate-y-[3px]" },
    { hintTier: 2, color: "caution", lift: "-translate-y-[3px]" },
    { hintTier: 3, color: "positive", lift: "-translate-y-[4px]" },
  ] as const)("colors and lifts a tier $hintTier hint", ({ hintTier, color, lift }) => {
    const card = createCardElement({ rank: 10, suit: "clubs" }, { presentation: "hint", hintTier });

    expect(card.classList).toContain("holdem-card--hinted");
    expect(card.classList).toContain(`border-${color}`);
    expect(card.classList).toContain("ring-2");
    expect(card.classList).toContain(`ring-${color}`);
    expect(card.classList).toContain(lift);
    expect(card.classList).not.toContain("holdem-card--winner");
  });

  it.each([
    { isCompact: false, fanAngle: "left", rotation: "-rotate-[3deg]" },
    { isCompact: false, fanAngle: "right", rotation: "rotate-[3deg]" },
    { isCompact: true, fanAngle: "left", rotation: "-rotate-[5deg]" },
    { isCompact: true, fanAngle: "right", rotation: "rotate-[5deg]" },
  ] as const)("fans a hole card by $rotation", ({ isCompact, fanAngle, rotation }) => {
    const card = createCardElement(isCompact ? null : { rank: 10, suit: "clubs" }, {
      isCompact,
      fanAngle,
    });

    expect(card.classList).toContain("origin-bottom");
    expect(card.classList).toContain(rotation);
    expect(card.classList).not.toContain("rotate-0");
    expect(card.className).not.toContain("showdown");
  });

  it.each([
    { showdownPush: "up", offset: "-translate-y-1" },
    { showdownPush: "down", offset: "translate-y-1" },
  ] as const)("straightens and pushes a visible card $showdownPush", ({ showdownPush, offset }) => {
    const card = createCardElement({ rank: 10, suit: "clubs" }, { showdownPush, fanAngle: "left" });

    expect(card.classList).toContain("rotate-0");
    expect(card.classList).not.toContain("origin-bottom");
    expect(card.className).not.toContain("rotate-[");
    expect(card.classList).toContain(`holdem-card--showdown-${showdownPush}`);
    expect(card.classList).toContain(offset);
    expect(card.classList).toContain(
      `motion-safe:animate-[holdem-showdown-push-${showdownPush}_var(--duration-slow)_var(--ease-out)]`,
    );
    expect(card.classList).not.toContain("holdem-card--loser");
  });

  it.each(["up", "down"] as const)("combines the %s push and delayed dim", (showdownPush) => {
    const card = createCardElement(
      { rank: 10, suit: "clubs" },
      { showdownPush, isLosingShowdown: true },
    );

    const animations = expectLosingCardStyles(card);
    expect(animations).toEqual([
      `motion-safe:animate-[holdem-showdown-push-${showdownPush}_var(--duration-slow)_var(--ease-out),holdem-loser-dim_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]`,
    ]);
  });

  it("delays dimming a losing card without a showdown push", () => {
    const card = createCardElement({ rank: 10, suit: "clubs" }, { isLosingShowdown: true });

    const animations = expectLosingCardStyles(card);
    expect(animations).toEqual([
      "motion-safe:animate-[holdem-loser-dim_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    ]);
  });

  it("delays dimming a losing opponent's cards without replacing the flip", () => {
    const card = createCardElement(
      { rank: 10, suit: "clubs" },
      { isCompact: true, presentation: "reveal", showdownPush: "down", isLosingShowdown: true },
    );

    const animations = expectLosingCardStyles(card);
    expect(animations).toEqual([
      "motion-safe:animate-[holdem-loser-dim_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    ]);
    expect(card.classList).toContain("scale-[1.06]");
    expect(card.classList).toContain("translate-y-1");
    expect(card.className).not.toContain("holdem-showdown-push");
    expect(card.querySelector(".holdem-card-flip")?.className).toContain(
      "motion-safe:animate-[holdem-card-flip",
    );
  });

  it("never dims a winning card even when marked as losing", () => {
    const card = createCardElement(
      { rank: 14, suit: "clubs" },
      { isWinner: true, isLosingShowdown: true, showdownPush: "up" },
    );

    expect(card.className).toContain("holdem-winner-lift");
    expect(card.className).not.toContain("holdem-loser-dim");
    expect(card.classList).not.toContain("holdem-card--loser");
    expect(card.classList).not.toContain("motion-reduce:opacity-55");
    expect(card.classList).not.toContain("motion-reduce:grayscale-[45%]");
  });

  it("combines the push and delayed winner lift without conflicting offsets", () => {
    const card = createCardElement(
      { rank: 14, suit: "clubs" },
      { isWinner: true, showdownPush: "up" },
    );

    expect(card.classList).toContain("-translate-y-1");
    expect(card.classList).not.toContain("-translate-y-[6px]");
    expect(card.className).toContain("var(--settle-delay,0ms)_both,holdem-showdown-push-up");
    expect(card.classList).toContain("ring-positive");
  });

  it("prioritizes the winner lift when a face is also hinted", () => {
    const card = createCardElement(
      { rank: 10, suit: "clubs" },
      { isWinner: true, presentation: "hint" },
    );

    expect(card.classList).toContain("holdem-card--winner");
    expect(card.classList).toContain("-translate-y-[6px]");
    expect(card.classList).toContain("border-positive");
    expect(card.classList).toContain("shadow-card");
    expect(card.classList).toContain("ring-2");
    expect(card.classList).toContain("ring-positive");
    expect(card.className).not.toContain("shadow-[");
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

  it.each(suits)("flips a compact ten of $suit in place", ({ suit, isRed }) => {
    const card = createCardElement({ rank: 10, suit }, { isCompact: true, presentation: "reveal" });

    expect(card.classList).toContain("holdem-card");
    expect(card.classList).toContain("holdem-card--reveal");
    expect(card.classList).toContain("holdem-card--compact");
    expect(card.classList.contains("holdem-card--red")).toBe(isRed);
    expect(card.classList).not.toContain("holdem-card--winner");
    expect(card.classList).toContain("w-9");
    expect(card.classList).toContain("aspect-5/7");
    expect(card.classList).toContain("font-bold");
    expect(card.classList).toContain("leading-[1.1]");
    expect(card.classList).not.toContain("holdem-card--dealt");
    expect(card.classList).toContain("[perspective:480px]");
    expect(card.getAttribute("role")).toBe("img");
    expect(card.lang).toBe("en");
    expect(card.getAttribute("aria-label")).toBe(`10 of ${suit}`);
    expect(card.textContent).toBe("10");

    const flip = card.querySelector(".holdem-card-flip");

    expect(flip?.classList).toContain("[transform-style:preserve-3d]");
    expect(flip?.classList).toContain(
      "motion-safe:animate-[holdem-card-flip_var(--reveal-duration,var(--duration-slow))_var(--ease-out)_var(--reveal-delay,0ms)_both]",
    );

    const front = flip?.querySelector(".holdem-card-front");

    expect(front?.classList).toContain("[backface-visibility:hidden]");
    expect(front?.classList).toContain("bg-white");
    expect(front?.classList).toContain("dark:bg-[#f4f5f7]");
    expect(front?.classList).toContain(isRed ? "text-suit-red" : "text-[#14171f]");
    expect(front?.classList).toContain("border-[#14171f]/16");
    expect(front?.classList).toContain("shadow-card");
    expect(front?.textContent).toBe("10");
    expect(front?.querySelector("svg > path")?.getAttribute("fill")).toBe("currentColor");

    const back = flip?.querySelector(".holdem-card-back");

    expect(back?.getAttribute("aria-hidden")).toBe("true");
    expect(back?.classList).toContain("[backface-visibility:hidden]");
    expect(back?.classList).toContain("[transform:rotateY(180deg)]");
    expect(back?.classList).toContain("motion-reduce:hidden");
    expect(back?.classList).toContain("shadow-card");
    expect(back?.className).toContain("repeating-linear-gradient");
    expect(back?.textContent).toBe("");
  });

  it("lifts a revealed winner while drawing the ring only on its front", () => {
    const card = createCardElement(
      { rank: 14, suit: "hearts" },
      { presentation: "reveal", isWinner: true },
    );

    expect(card.classList).toContain("holdem-card--winner");
    expect(card.classList).toContain("w-full");
    expect(card.classList).toContain("-translate-y-[6px]");
    expect(card.classList).toContain(
      "motion-safe:animate-[holdem-reveal-lift_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    );
    expect(card.classList).not.toContain("border");
    expect(card.classList).not.toContain("border-white");
    expect(card.classList).not.toContain("bg-white");
    expect(card.className).not.toContain("shadow");
    expect(card.classList).not.toContain("ring-2");
    expect(card.className).not.toContain("holdem-reveal-ring");
    expect(card.className).not.toContain("holdem-winner-lift");

    const front = card.querySelector(".holdem-card-front");

    expect(front?.classList).toContain("border-positive");
    expect(front?.classList).toContain("shadow-card");
    expect(front?.classList).toContain("ring-2");
    expect(front?.classList).toContain("ring-positive");
    expect(front?.classList).toContain(
      "motion-safe:animate-[holdem-reveal-ring_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    );
    expect(front?.classList).not.toContain("-translate-y-[6px]");
  });
});
