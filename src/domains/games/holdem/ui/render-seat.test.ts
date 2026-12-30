// @vitest-environment happy-dom
// cspell:words allin preflop
import { describe, expect, it } from "vitest";

import { HOLDEM_PACING_PROFILES } from "../constants/pacing.ts";
import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import type { GameState, PlayerAction } from "../types/game.ts";
import { describeTableTransition } from "./describe-table-transition.ts";
import { formatCardCode } from "./format-card-code.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";
import { renderSeat } from "./render-seat.ts";

const labels = getHoldemLabels("en");
const { normal } = HOLDEM_PACING_PROFILES;
const match = createMatch(
  [
    { id: "A", name: "Alice", kind: "human" },
    { id: "B", name: "Bob", kind: "human" },
  ],
  { startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  () => 0.5,
);
const opening = projectTableView(match, "B");

/** 덱 순서가 바뀌어도 실제 승자의 족보에 쓰인 카드만 강조합니다. */
function createShowdown() {
  const shoved = applyAction(match, { type: "all-in" });
  const showdown = applyAction(shoved, { type: "call" });
  const { result } = showdown;
  expect.assert(result);
  const winningCards = new Set(
    result.showdowns
      .filter(({ seatId }) => result.winners.includes(seatId))
      .flatMap(({ hand }) => hand.bestCards.map(formatCardCode)),
  );

  return { shoved, showdown, winningCards, winnerId: result.winners[0] };
}

/** 한 요소에서 서로 덮어쓸 수 있는 애니메이션 유틸리티를 모두 찾습니다. */
function animationClasses(element: Element) {
  return Array.from(element.classList).filter((name) => name.includes("animate-"));
}

function expectSeatLabel(element: Element | null, leading: "leading-none" | "leading-tight") {
  expect(element?.classList).toContain("text-xs");
  expect(element?.classList).toContain(leading);
  expect(element?.className).not.toMatch(/text-\[[\d.]+(?:rem|px)\]/u);
  expect(element?.classList).not.toContain("font-[750]");
}

/** 용어 설명이 처음에는 닫혀 있고 모바일에서 배지 바깥까지 누를 수 있는지 확인합니다. */
function expectTermButton(badge: Element) {
  expect(badge.matches('button[type="button"]')).toBe(true);
  expect(badge.getAttribute("aria-expanded")).toBe("false");
  expect(badge.classList).toContain("relative");
  expect(badge.classList).toContain("max-sm:after:absolute");
  expect(badge.classList).toContain("max-sm:after:-inset-2.5");
  expect(badge.classList).toContain("max-sm:after:min-h-[44px]");
  expect(badge.classList).toContain("max-sm:after:min-w-[44px]");
  expect(badge.classList).toContain("max-sm:after:content-['']");
  expect(badge.classList).not.toContain("truncate");
}

describe("renderSeat", () => {
  it.each(["ko", "en"])("renders a round dealer button and blind capsules in %s", (locale) => {
    const copy = getHoldemLabels(locale);
    const transition = describeTableTransition(null, opening, normal);
    const titles = [copy.dealerTitle, copy.smallBlindTitle, copy.bigBlindTitle];
    const markers = opening.seats.flatMap((seat) => {
      const root = renderSeat(seat, opening, copy, new Set(), transition);

      return Array.from(
        root.querySelectorAll(".holdem-seat-heading :is(.holdem-dealer, .holdem-blind)"),
      );
    });

    expect(markers.map((marker) => marker.textContent)).toEqual(["D", "SB", "BB"]);
    expect(markers.map((marker) => marker.getAttribute("data-term"))).toEqual([
      "table:dealer",
      "table:small-blind",
      "table:big-blind",
    ]);
    expect(markers.map((marker) => marker.getAttribute("data-focus-key"))).toEqual([
      "seat:A:table:dealer",
      "seat:A:table:small-blind",
      "seat:B:table:big-blind",
    ]);
    expect(markers.map((marker) => marker.getAttribute("aria-label"))).toEqual(titles);

    for (const marker of markers) {
      expectTermButton(marker);
      expect(marker.hasAttribute("title")).toBe(false);
      expect(marker.hasAttribute("role")).toBe(false);
      expectSeatLabel(marker, "leading-none");
      expect(marker.classList).toContain("cursor-help");
      expect(marker.classList).toContain("rounded-full");
      expect(marker.classList).toContain("font-bold");
      expect(marker.classList).not.toContain("font-extrabold");
      expect(marker.classList).toContain("max-sm:not-last:after:-translate-x-3.5");
      expect(marker.classList).toContain("max-sm:[.holdem-dealer+&]:after:translate-x-1.5");
    }

    const [dealer, ...blinds] = markers;
    expect.assert(dealer);
    expect(dealer.classList).toContain("holdem-dealer");
    expect(dealer.classList).toContain("size-5.5");
    expect(dealer.classList).toContain("max-sm:size-5");

    for (const blind of blinds) {
      expect(blind.classList).toContain("holdem-blind");
      expect(blind.classList).toContain("h-5.5");
      expect(blind.classList).toContain("min-w-5.5");
      expect(blind.classList).toContain("px-1.5");
      expect(blind.classList).toContain("max-sm:h-5");
      expect(blind.classList).toContain("max-sm:min-w-5");
      expect(blind.classList).not.toContain("size-5.5");
      expect(blind.classList).not.toContain("max-sm:size-5");
    }
  });

  it("keeps both of the viewer's cards readable after folding", () => {
    const previous = projectTableView(match, "A");
    const view = projectTableView(applyAction(match, { type: "fold" }), "A");
    const transition = describeTableTransition(previous, view, normal);
    const folded = renderSeat(view.seats[0], view, labels, new Set(), transition);
    const cards = folded.querySelector(".holdem-hole");

    expect.assert(cards);
    expect(folded.classList).toContain("holdem-seat--folded");
    expect(cards.querySelectorAll(".holdem-card:not(.holdem-card--back)")).toHaveLength(2);
    expect(cards.classList).not.toContain("opacity-40");
    expect(cards.querySelector(".opacity-40")).toBeNull();
    expect(cards.classList).toContain("-space-x-1.5");
    expect(folded.querySelector(".holdem-showdown-hand, .holdem-card--loser")).toBeNull();
  });

  it("dims folded opponents and their card backs but keeps winners visible even when sitting out", () => {
    const view = projectTableView(applyAction(match, { type: "fold" }), "B");
    const transition = describeTableTransition(opening, view, normal);
    const folded = renderSeat(view.seats[0], view, labels, new Set(), transition);
    const winner = renderSeat(
      { ...view.seats[1], isSittingOut: true },
      view,
      labels,
      new Set(),
      transition,
    );

    expect(folded.classList).toContain("opacity-65");
    expect(folded.querySelector(".holdem-hole")?.classList).toContain("opacity-40");
    const backs = folded.querySelectorAll(".holdem-hole .holdem-card--back");
    expect(backs).toHaveLength(2);

    for (const back of backs) {
      expect(back.childElementCount).toBe(0);
      expect(back.classList).not.toContain("holdem-card--reveal");
    }

    expect(winner.classList).toContain("holdem-seat--winner");
    expect(winner.classList).not.toContain("opacity-65");
  });

  const table = createMatch(
    ["A", "B", "C", "D", "E", "F"].map((id) => ({
      id,
      name: id,
      kind: "human",
      stack: id === "F" ? 0 : 752,
    })),
    {},
    () => 0.5,
  );
  const allIn = applyAction(table, { type: "all-in" });

  it.each([
    { locale: "ko", stack: 0, status: "탈락" },
    { locale: "en", stack: 0, status: "Eliminated" },
    { locale: "ko", stack: 1, status: "자리 비움" },
    { locale: "en", stack: 1, status: "Out" },
  ])("shows $status for a sitting-out seat with $stack chips", ({ locale, stack, status }) => {
    const view = projectTableView(table, "B");
    const seat = { ...view.seats[5], stack };
    const transition = describeTableTransition(null, view, normal);
    const root = renderSeat(seat, view, getHoldemLabels(locale), new Set(), transition);

    expect(root.querySelector(".holdem-seat-state")?.textContent).toBe(status);
    expect(root.classList).toContain("opacity-65");
  });

  describe.each([
    { state: "idle", index: 0, game: table, status: undefined },
    { state: "active", index: 3, game: table, status: undefined },
    { state: "all-in", index: 3, game: allIn, status: "올인" },
    { state: "eliminated", index: 5, game: table, status: "탈락" },
  ])("$state at a six-seat table", ({ state, index, game, status }) => {
    /** 내 좌석과 상대 좌석에서 이름, 칩, 액션, 상태를 표시할 공간을 확인합니다. */
    function expectSeatLayout(viewerId: string) {
      const view = projectTableView(game, viewerId);
      const transition = describeTableTransition(projectTableView(table, viewerId), view, normal);
      const root = renderSeat(
        view.seats[index],
        view,
        getHoldemLabels("ko"),
        new Set(),
        transition,
      );
      const [info] = root.children;
      const cards = root.querySelector(".holdem-hole");
      expect.assert(cards);
      const [heading, stack, action, meta] = info.children;

      expect(info.matches(".holdem-seat-info.flex-col.w-full")).toBe(true);
      expect(info.classList).toContain("gap-1");
      expect(info.classList).not.toContain("flex-wrap");
      expect(heading.matches(".holdem-seat-heading.flex-nowrap")).toBe(true);
      expect(stack.classList).toContain("holdem-stack");
      expect(action.matches(".holdem-seat-action.flex-nowrap.whitespace-nowrap")).toBe(true);
      expect(meta.matches(".holdem-seat-meta.flex-nowrap.whitespace-nowrap")).toBe(true);
      expect(meta.classList).toContain("min-h-5");

      for (const [row, height, mobileHeight] of [
        [heading, "h-5.5", "h-5"],
        [stack, "h-5", "h-4.5"],
        [action, "h-6", "h-5.5"],
      ] as const) {
        expect(row.classList).toContain(height);
        expect(row.classList).toContain(`max-sm:${mobileHeight}`);
      }

      const isOpponent = viewerId !== view.seats[index].id;
      const isThinking = state === "active" && isOpponent;
      const isAllIn = state === "all-in";

      expect(action.children).toHaveLength(isThinking || isAllIn ? 1 : 0);
      expect(action.querySelector(".holdem-thinking")?.textContent).toBe(
        isThinking ? "고민 중" : undefined,
      );
      expect(action.querySelector(".holdem-callout")?.textContent).toBe(
        isAllIn ? "올인 752" : undefined,
      );
      expect(meta.children).toHaveLength(isAllIn ? 2 : status ? 1 : 0);
      expect(meta.querySelector(".holdem-commitment")?.textContent).toBe(
        isAllIn ? "베팅 752" : undefined,
      );
      expect(meta.querySelector(".holdem-seat-state")?.textContent).toBe(status);
      expect(root.querySelector(".holdem-winnings")).toBeNull();
      expect(cards.classList).toContain("holdem-hole");
      expect(cards.classList).not.toContain("gap-1");

      const rotations = Array.from(cards.children, (card) =>
        Array.from(card.classList).find((name) => name.includes("rotate-")),
      );
      const expectedRotations = isOpponent
        ? ["-rotate-[5deg]", "rotate-[5deg]"]
        : ["-rotate-[3deg]", "rotate-[3deg]"];
      expect(rotations).toEqual(state === "eliminated" ? [] : expectedRotations);

      return { root, info, cards };
    }

    it("reserves compact card width and height for the opponent", () => {
      const { root, info, cards } = expectSeatLayout("B");

      expect(info.children).toHaveLength(4);
      expect(
        root.querySelector(".holdem-seat-hint, .holdem-you-tag, .holdem-hole-tray"),
      ).toBeNull();
      expect(root.classList).toContain("border");
      expect(root.classList).not.toContain("border-2");
      expect(root.classList).toContain("gap-1");
      expect(root.classList).toContain("p-2");
      expect(root.classList).toContain("max-sm:basis-[28%]");
      expect(cards.classList).toContain("h-[3.15rem]");
      expect(cards.classList).toContain("-space-x-2");
      expect(cards.classList).toContain("w-19");
      expect(cards.classList).toContain("max-sm:w-[calc(clamp(1.75rem,8vw,2.25rem)*2+0.25rem)]");
      expect(cards.classList).toContain("max-sm:h-[calc(clamp(1.75rem,8vw,2.25rem)*7/5)]");
    });

    it("keeps the viewer's two-column grid and reserves both cards", () => {
      const { root, info, cards } = expectSeatLayout(game.seats[index].id);
      const column = root.children[1];
      const [tray, hintSlot] = column.children;

      const borderClasses =
        state === "active"
          ? ["border-caution", "ring-2", "ring-caution/25"]
          : ["border-line-strong"];

      expect(root.classList).toContain("border-2");
      expect(root.classList).not.toContain("border");
      expect(Array.from(root.classList)).toEqual(expect.arrayContaining(borderClasses));
      const tag = info.querySelector(".holdem-seat-heading > .holdem-you-tag");
      expect(tag?.textContent).toBe("나");
      expect(tag?.nextElementSibling?.classList).toContain("holdem-name");
      expect(tag?.classList).toContain("bg-ink");
      expect(tag?.classList).toContain("text-canvas");
      expect(root.classList).toContain("grid");
      expect(root.classList).not.toContain("flex");
      expect(root.classList).toContain("grid-cols-[minmax(0,1fr)_auto]");
      expect(root.classList).not.toContain("min-h-32");
      expect(root.classList).toContain("gap-3");
      expect(root.classList).toContain("p-4");
      expect(root.classList).toContain("max-sm:gap-2");
      expect(info.classList).toContain("min-h-27");
      expect(info.children).toHaveLength(4);
      expect(column.matches(".holdem-hero-cards.flex.flex-col.items-center")).toBe(true);
      expect(column.classList).toContain("gap-1.5");
      expect(tray.matches(".holdem-hole-tray.rounded-xl.border.border-line.bg-panel")).toBe(true);
      expect(tray.firstElementChild).toBe(cards);
      expect(cards.classList).toContain("-space-x-1.5");
      expect(hintSlot.matches(".holdem-seat-hint.flex-nowrap.whitespace-nowrap")).toBe(true);
      expect(hintSlot.classList).toContain("w-full");
      expect(hintSlot.classList).not.toContain("w-0");
      expect(hintSlot.classList).toContain("h-5");
      expect(hintSlot.classList).toContain("max-sm:h-4.5");
      expect(hintSlot.childElementCount).toBe(0);
      expect(cards.classList).toContain("w-[calc(clamp(3.125rem,5vw,4.5rem)*2+0.25rem)]");
      expect(cards.classList).toContain("h-[calc(clamp(3.125rem,5vw,4.5rem)*7/5)]");
      expect(cards.classList).toContain("max-sm:w-30");
      expect(cards.classList).toContain("max-sm:h-[calc(3.625rem*7/5)]");
    });
  });

  it("ignores viewer hints even when the opponent's matching cards are revealed", () => {
    const { showdown } = createShowdown();
    const view = projectTableView(showdown, "A");
    const transition = describeTableTransition(view, view, normal);
    const root = renderSeat(view.seats[1], view, labels, new Set(), transition, {
      handBadge: "Pair",
      hintedCards: new Set(view.seats[1].holeCards?.map(formatCardCode)),
    });

    expect(root.querySelector(".holdem-seat-info")?.children).toHaveLength(4);
    expect(root.querySelectorAll(".holdem-card--compact:not(.holdem-card--back)")).toHaveLength(2);
    expect(
      root.querySelector(".holdem-seat-hint, .holdem-hand-badge, .holdem-card--hinted"),
    ).toBeNull();
  });

  it("links the viewer's made hand badge to its glossary term", () => {
    const transition = describeTableTransition(null, opening, normal);
    const root = renderSeat(opening.seats[1], opening, labels, new Set(), transition, {
      handBadge: "Pair",
      handTermKey: "category:one-pair",
      hintedCards: new Set(["2s", "2h"]),
    });

    const badge = root.querySelector(".holdem-seat-hint > .holdem-hand-badge");

    expect.assert(badge instanceof HTMLButtonElement);
    expectTermButton(badge);
    expect(badge.dataset.term).toBe("category:one-pair");
    expect(badge.dataset.focusKey).toBe("viewer:hand-badge");
    expect(badge.dataset.testid).toBe("holdem-hand-badge");
    expect(badge.querySelector("[data-testid]")).toBeNull();
    expect(badge.dataset.handTier).toBe("1");
    expect(badge.querySelector(".holdem-hand-pips")?.getAttribute("aria-label")).toBe(
      "Hand strength 2/5",
    );
    expect(badge.textContent).toBe("Pair");
    expect(badge.querySelector(".truncate")?.textContent).toBe("Pair");
    expect(badge.classList).toContain("holdem-hand-badge--made");
    expect(badge.classList).toContain("decoration-dotted");
    expectSeatLabel(badge, "leading-none");
  });

  it("keeps the badge as a span without a term and highlights only the matching card", () => {
    const transition = describeTableTransition(opening, opening, normal);
    const root = renderSeat(opening.seats[1], opening, labels, new Set(), transition, {
      handBadge: "Pair",
      hintedCards: new Set(["2s", "2h"]),
    });

    const badge = root.querySelector('.holdem-seat-hint > span[data-testid="holdem-hand-badge"]');
    const hinted = root.querySelectorAll(".holdem-hole .holdem-card--hinted");

    expect(root.querySelector(".holdem-seat-info")?.children).toHaveLength(4);
    expectSeatLabel(badge, "leading-none");
    expect(badge?.hasAttribute("data-term")).toBe(false);
    expect(badge?.hasAttribute("data-focus-key")).toBe(false);
    expect(badge?.hasAttribute("aria-expanded")).toBe(false);
    expect(badge?.querySelector("[data-testid]")).toBeNull();
    expect(badge?.classList).not.toContain("max-sm:after:content-['']");
    expect(badge?.textContent).toBe("Pair");
    expect(badge?.classList).toContain("holdem-hand-badge--made");
    expect(badge?.classList).toContain("text-canvas");
    expect(badge?.querySelector(".truncate")?.textContent).toBe("Pair");
    expect(hinted).toHaveLength(1);
    expect(hinted[0].getAttribute("aria-label")).toBe("2 of spades");
  });

  it("shows a muted badge without a made hand", () => {
    const transition = describeTableTransition(null, opening, normal);
    const root = renderSeat(opening.seats[1], opening, labels, new Set(), transition, {
      handBadge: "High",
      handTermKey: null,
      handTier: null,
      handPips: null,
      hintedCards: new Set(),
    });

    const badge = root.querySelector('.holdem-seat-hint > span[data-testid="holdem-hand-badge"]');

    expectSeatLabel(badge, "leading-none");
    expect(badge?.textContent).toBe("High");
    expect(badge?.getAttribute("data-hand-tier")).toBe("0");
    expect(badge?.querySelector(".holdem-hand-pips")?.getAttribute("aria-label")).toBe(
      "Hand strength 1/5",
    );
    expect(badge?.classList).toContain("holdem-hand-badge");
    expect(badge?.classList).toContain("text-ink-muted");
    expect(badge?.classList).not.toContain("holdem-hand-badge--made");
    expect(root.querySelector(".holdem-card--hinted")).toBeNull();
  });

  it.each([
    { tier: 0, pips: 1, style: ".border-line.bg-panel.font-medium.text-ink-muted" },
    { tier: 1, pips: 3, style: ".border-ink.bg-ink.font-bold.text-canvas" },
    { tier: 2, pips: 4, style: ".border-caution.bg-caution-surface.font-bold.text-caution" },
    { tier: 3, pips: 5, style: ".border-positive.bg-positive.font-extrabold.text-canvas" },
  ] as const)("renders tier $tier with $pips filled dots", ({ tier, pips, style }) => {
    const transition = describeTableTransition(opening, opening, normal);
    const copy = getHoldemLabels("ko");
    const root = renderSeat(opening.seats[1], opening, copy, new Set(), transition, {
      handBadge: "족보",
      handTier: tier,
      handPips: pips,
      hintedCards: new Set(["2s"]),
    });
    const badge = root.querySelector(
      `.holdem-hero-cards .holdem-hand-badge[data-hand-tier="${tier}"]`,
    );
    expect.assert(badge);
    expect(badge.matches(style)).toBe(true);
    expect(badge.classList.contains("holdem-hand-badge--made")).toBe(tier > 0);
    expect(badge.classList).not.toContain("holdem-hand-badge--upgraded");
    expect(badge.className).not.toContain("holdem-tier-pop");
    const meter = badge.querySelector(".holdem-hand-pips");
    expect.assert(meter);
    expect(meter.getAttribute("aria-label")).toBe(`족보 강도 ${pips}/5`);
    expect(meter.children).toHaveLength(5);
    for (const [index, dot] of Array.from(meter.children).entries()) {
      expect(dot.classList).toContain("size-1.5");
      expect(dot.matches(".rounded-full.bg-current")).toBe(true);
      expect(dot.classList.contains("opacity-25")).toBe(index >= pips);
    }
    expect(root.querySelector(".holdem-card--hinted")?.classList).toContain(
      tier === 3 ? "ring-positive" : "ring-caution",
    );
  });

  it("animates an upgraded badge even when no hole card is highlighted", () => {
    const transition = describeTableTransition(opening, opening, normal);
    const root = renderSeat(opening.seats[1], opening, labels, new Set(), transition, {
      handBadge: "Flush",
      handTier: 2,
      isTierUpgraded: true,
    });

    const badge = root.querySelector(".holdem-hand-badge--made.holdem-hand-badge--upgraded");
    expect(badge?.classList).toContain(
      "motion-safe:animate-[holdem-tier-pop_var(--duration-slow)_var(--ease-out)]",
    );
    expect(badge?.querySelector(".holdem-hand-pips")?.getAttribute("aria-label")).toBe(
      "Hand strength 2/5",
    );
  });

  it.each(["", null])("keeps the viewer's hint row empty for a %j badge", (handBadge) => {
    const transition = describeTableTransition(null, opening, normal);
    const root = renderSeat(opening.seats[1], opening, labels, new Set(), transition, {
      handBadge,
    });

    expect(root.querySelector(".holdem-seat-hint")?.childElementCount).toBe(0);
  });

  it("staggers three thinking dots and deals two opaque cards to the active opponent", () => {
    const transition = describeTableTransition(null, opening, normal);
    const root = renderSeat(opening.seats[0], opening, labels, new Set(), transition);

    expect(root.classList).toContain("holdem-seat--active");
    expect(root.classList).not.toContain("opacity-65");
    expect(root.classList).toContain("border-caution");
    expect(root.classList).toContain("ring-1");
    expect(root.classList).toContain("ring-caution");
    expect(root.className).not.toContain("[box-shadow:");
    const dealer = root.querySelector(".holdem-dealer");
    expect(dealer?.classList).toContain("bg-caution-surface");
    expect(dealer?.classList).toContain("text-caution");
    expect(root.querySelector(".holdem-thinking")?.classList).toContain("text-caution");
    expect(root.classList).toContain("holdem-seat--thinking");
    expect(root.classList).toContain(
      "motion-safe:animate-[holdem-think-ring_1.5s_ease-in-out_infinite]",
    );
    const dots = root.querySelectorAll('.holdem-thinking span[aria-hidden="true"]');
    expect(dots).toHaveLength(3);

    for (const dot of dots) {
      expect(dot.classList).toContain(
        "motion-safe:animate-[holdem-think-dot_1.2s_ease-in-out_infinite]",
      );
    }

    expect(dots[0].className).not.toContain("animation-delay");
    expect(dots[1].classList).toContain("[animation-delay:160ms]");
    expect(dots[2].classList).toContain("[animation-delay:320ms]");
    expect(root.querySelector(".holdem-thinking .holdem-sr-only")?.textContent).toBe("Thinking");

    const backs = root.querySelectorAll<HTMLElement>(".holdem-hole .holdem-card--back");
    expect(backs).toHaveLength(2);
    expect(Array.from(backs, (card) => card.style.getPropertyValue("--deal-delay"))).toEqual([
      "0ms",
      "80ms",
    ]);

    for (const back of backs) {
      expect(back.classList).toContain("holdem-card--compact");
      expect(back.classList).toContain("holdem-card--dealt");
      expect(back.getAttribute("aria-label")).toBe("Face down");
      expect(back.childNodes).toHaveLength(0);
    }

    const stack = root.querySelector(".holdem-stack");
    expect(stack?.getAttribute("aria-label")).toBe("Stack 990");
    expect(stack?.classList).toContain("before:border-dashed");
    expect(stack?.classList).toContain("before:outline-current");
    expect(stack?.classList).not.toContain("holdem-stack--changed");
    const commitment = root.querySelector(".holdem-commitment");
    expect(commitment?.textContent).toBe("Bet 10");
    expect(commitment?.matches(".rounded-full.border.border-line.bg-panel.font-semibold")).toBe(
      true,
    );
    expect(commitment?.classList).toContain("before:border-dashed");
    expect(commitment?.classList).toContain("before:text-caution");
    expect(commitment?.classList).toContain("text-xs/[1.4]");
  });

  it("flips only the opponent's newly visible cards before lifting the winning hand", () => {
    const { shoved, showdown, winningCards } = createShowdown();
    const previous = projectTableView(shoved, "A");
    const view = projectTableView(showdown, "A");
    const transition = describeTableTransition(previous, view, normal);
    const opponent = renderSeat(view.seats[1], view, labels, winningCards, transition);
    const viewer = renderSeat(view.seats[0], view, labels, winningCards, transition);

    expect(previous.seats[1].holeCards).toBeNull();
    expect.assert(view.result);
    const isLosingOpponent = !view.result.winners.includes(view.seats[1].id);
    const flips = opponent.querySelectorAll<HTMLElement>(".holdem-hole .holdem-card--reveal");
    expect(Array.from(flips, (card) => card.style.getPropertyValue("--reveal-delay"))).toEqual([
      "0ms",
      "70ms",
    ]);

    for (const [index, card] of flips.entries()) {
      const holeCard = view.seats[1].holeCards?.[index];
      expect.assert(holeCard);
      const isWinner = winningCards.has(formatCardCode(holeCard));

      expect(card.classList.contains("holdem-card--winner")).toBe(isWinner);
      expect(card.classList).toContain("holdem-card--showdown-down");
      expect(card.classList).toContain("rotate-0");
      expect(card.className).not.toContain("holdem-showdown-push");
      expect(card.querySelector(".holdem-card-flip")).not.toBeNull();
      expect(card.classList).not.toContain("holdem-card--dealt");
      expect(card.style.getPropertyValue("--reveal-duration")).toBe("340ms");
      expect(card.style.getPropertyValue("--settle-delay")).toBe(
        isWinner || isLosingOpponent ? "2300ms" : "",
      );
    }

    expect(viewer.querySelectorAll(".holdem-hole .holdem-card")).toHaveLength(2);
    expect(viewer.querySelectorAll(".holdem-card--showdown-up.rotate-0")).toHaveLength(2);
    expect(viewer.querySelector(".holdem-card--reveal")).toBeNull();
  });

  it("shows both evaluated hands at settlement and dims only the losing pair of cards", () => {
    const { shoved, showdown, winningCards, winnerId } = createShowdown();
    const view = projectTableView(showdown, winnerId);
    const transition = describeTableTransition(projectTableView(shoved, winnerId), view, normal);
    expect.assert(view.result);
    expect(view.result.showdowns).toHaveLength(2);

    for (const { seatId, hand } of view.result.showdowns) {
      const seat = view.seats.find(({ id }) => id === seatId);
      expect.assert(seat);
      const root = renderSeat(seat, view, labels, winningCards, transition);
      const badge = root.querySelector<HTMLElement>(".holdem-showdown-hand");
      const cards = root.querySelector(".holdem-hole");
      expect.assert(badge && cards);
      expect(badge.textContent).toBe(labels.categories[hand.category]);
      expect(badge.style.getPropertyValue("--settle-delay")).toBe("2300ms");
      expect(badge.classList).toContain(
        "motion-safe:animate-[holdem-status-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
      );
      expect(cards.classList).toContain("gap-1");
      expect(cards.className).not.toContain("-space-x-");
      expect(cards.querySelector(".origin-bottom")).toBeNull();
      expect(root.querySelector(".holdem-commitment, .holdem-callout--persisted")).toBeNull();

      const isWinner = seatId === winnerId;
      const badgePosition = isWinner
        ? ".holdem-hero-cards .holdem-showdown-hand"
        : ".holdem-hole + .holdem-showdown-hand";
      const badgeStyle = isWinner
        ? ".border-positive.bg-positive.text-canvas.font-bold"
        : ".border-line.bg-panel.text-ink-muted.font-medium";
      const losingCardCount = isWinner ? 0 : 2;

      expect(root.querySelector(badgePosition)).toBe(badge);
      expect(badge.matches(badgeStyle)).toBe(true);
      const losingCards = cards.querySelectorAll<HTMLElement>(".holdem-card--loser");
      expect(losingCards).toHaveLength(losingCardCount);

      for (const card of losingCards) {
        expect(card.classList).toContain("motion-reduce:opacity-55");
        expect(card.classList).toContain("motion-reduce:grayscale-[45%]");
        expect(card.className).toContain("holdem-loser-dim");
        expect(card.style.getPropertyValue("--settle-delay")).toBe(
          `${transition.settlementDelayMs}ms`,
        );
      }
    }
  });

  it("keeps a folded nonparticipant's cards face down and fanned during showdown", () => {
    const folded = applyAction(table, { type: "fold" });
    const pushed = applyAction(folded, { type: "all-in" });
    const called = applyAction(pushed, { type: "call" });
    const headsUp = applyAction(applyAction(called, { type: "fold" }), { type: "fold" });
    const view = projectTableView(headsUp, "A");
    const transition = describeTableTransition(projectTableView(folded, "A"), view, normal);
    const root = renderSeat(view.seats[3], view, labels, new Set(), transition);

    expect(view.result?.reason).toBe("showdown");
    expect(root.querySelectorAll(".holdem-card--back.origin-bottom")).toHaveLength(2);
    expect(root.querySelector(".holdem-hole")?.classList).toContain("-space-x-2");
    expect(root.querySelector(".holdem-showdown-hand, .holdem-card--loser, .rotate-0")).toBeNull();
  });

  it("delays the winner, payout and winning cards together without dealing again", () => {
    const { shoved, showdown, winningCards, winnerId } = createShowdown();
    const view = projectTableView(showdown, winnerId);
    const winner = view.seats.find(({ id }) => id === winnerId);
    expect.assert(winner?.holeCards);
    const transition = describeTableTransition(projectTableView(shoved, winnerId), view, normal);
    const root = renderSeat(winner, view, labels, winningCards, transition, {
      hintedCards: winningCards,
    });

    expect(root.classList).toContain("holdem-seat--winner");
    expect(root.classList).toContain("border-2");
    expect(root.classList).not.toContain("opacity-65");
    expect(root.classList).toContain("border-positive");
    expect(root.classList).toContain("ring-1");
    expect(root.classList).toContain("ring-positive");
    expect(root.className).not.toContain("[box-shadow:");
    expect(root.classList).toContain(
      "motion-safe:animate-[holdem-seat-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    );
    expect(transition.settlementDelayMs).toBeGreaterThan(0);
    const delay = `${transition.settlementDelayMs}ms`;
    expect(root.style.getPropertyValue("--settle-delay")).toBe(delay);
    const winnings = root.querySelector(".holdem-seat-meta > .holdem-winnings");
    expect(winnings?.classList).toContain("text-positive");
    expect(winnings?.textContent).toBe("Winner +2000");
    expect(winnings?.classList).toContain(
      "motion-safe:animate-[holdem-status-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    );
    expect(
      root.querySelector(".holdem-thinking, .holdem-commitment, .holdem-seat-state"),
    ).toBeNull();
    const cards = root.querySelectorAll<HTMLElement>(".holdem-card--winner");
    const winningHoleCards = winner.holeCards.filter((card) =>
      winningCards.has(formatCardCode(card)),
    );
    expect(winningHoleCards.length).toBeGreaterThan(0);
    expect(cards).toHaveLength(winningHoleCards.length);
    expect(root.querySelector(".holdem-card--hinted")).toBeNull();

    for (const card of cards) {
      expect(card.style.getPropertyValue("--settle-delay")).toBe(delay);
      expect(card.classList).not.toContain("holdem-card--compact");
      expect(card.classList).not.toContain("holdem-card--dealt");
      expect(card.className).toContain("motion-safe:animate-[holdem-winner-lift");
    }
  });

  it("renders seats named after prototype keys without phantom actions", () => {
    const initial = createMatch(
      ["toString", "constructor"].map((id) => ({ id, name: id, kind: "human" })),
      undefined,
      () => 0.5,
    );
    const view = projectTableView(initial, "toString");
    const transition = {
      ...describeTableTransition(null, view, normal),
      seatLastActions: new Map(),
    };

    for (const seat of view.seats) {
      const root = renderSeat(seat, view, labels, new Set(), transition);

      expect(root.querySelector(".holdem-name")?.textContent).toBe(seat.id);
      expect(root.querySelector(".holdem-callout")).toBeNull();
    }
  });

  it("keeps the winning seat animation separate from the final river check", () => {
    const initial = createMatch(
      match.seats.map(({ id, name, kind }) => ({ id, name, kind })),
      undefined,
      () => 0.3,
    );
    let state = applyAction(initial, { type: "call" });
    for (let index = 0; index < 6; index++) {
      state = applyAction(state, { type: "check" });
    }

    const previous = projectTableView(state, "A");
    const view = projectTableView(applyAction(state, { type: "check" }), "A");
    const transition = describeTableTransition(previous, view, normal);
    const root = renderSeat(view.seats[0], view, labels, new Set(), transition);
    const cards = root.querySelector(".holdem-hole.holdem-hole--checked");

    expect(previous.street).toBe("river");
    expect(view.result?.reason).toBe("showdown");
    expect(root.classList).toContain("holdem-seat--winner");
    expect.assert(cards);
    expect(animationClasses(root)).toEqual([expect.stringContaining("holdem-seat-settle")]);
    expect(animationClasses(cards)).toEqual([expect.stringContaining("holdem-check-tap")]);
  });

  it("keeps the big blind's thinking ring separate from the preflop check", () => {
    const called = applyAction(match, { type: "call" });
    const previous = projectTableView(called, "A");
    const view = projectTableView(applyAction(called, { type: "check" }), "A");
    const transition = describeTableTransition(previous, view, normal);
    const root = renderSeat(view.seats[1], view, labels, new Set(), transition);
    const cards = root.querySelector(".holdem-hole.holdem-hole--checked");

    expect(previous.actingSeatId).toBe(previous.bigBlindSeatId);
    expect(view.street).toBe("flop");
    expect(root.classList).toContain("holdem-seat--thinking");
    expect.assert(cards);
    expect(animationClasses(root)).toEqual([expect.stringContaining("holdem-think-ring")]);
    expect(animationClasses(cards)).toEqual([expect.stringContaining("holdem-check-tap")]);
  });

  describe.each(["up", "down"])("seat motion toward the board (%s)", (direction) => {
    const flop = applyAction(applyAction(match, { type: "call" }), { type: "check" });

    /** 행동 직후와 같은 화면을 다시 그렸을 때의 좌석을 비교합니다. */
    function renderAction(state: GameState, action: PlayerAction) {
      const opponent = state.seats.find(({ id }) => id !== state.actingSeatId);
      expect.assert(opponent);
      const viewerId = direction === "up" ? state.actingSeatId : opponent.id;
      const previous = projectTableView(state, viewerId);
      const view = projectTableView(applyAction(state, action), viewerId);
      const seat = view.seats.find(({ id }) => id === state.actingSeatId);
      expect.assert(seat);
      const transition = describeTableTransition(previous, view, normal);
      const refresh = describeTableTransition(view, view, normal);
      expect(refresh.latestAction).toBeNull();

      return {
        latest: renderSeat(seat, view, labels, new Set(), transition),
        refreshed: renderSeat(seat, view, labels, new Set(), refresh),
      };
    }

    it("moves folded cards once and keeps their visibility on refresh", () => {
      const { latest, refreshed } = renderAction(table, { type: "fold" });
      const cards = latest.querySelector(".holdem-hole--muck");
      expect(cards?.classList).toContain(
        `motion-safe:animate-[holdem-card-muck-${direction}_320ms_var(--ease-out)_both]`,
      );
      const resting = refreshed.querySelector(".holdem-hole");
      expect(resting?.classList.contains("opacity-40")).toBe(direction === "down");
      expect(resting?.classList).not.toContain("holdem-hole--muck");
      expect(resting?.className).not.toContain("holdem-card-muck");
    });

    it("taps the hole cards twice only on a fresh check", () => {
      const { latest, refreshed } = renderAction(flop, { type: "check" });
      const cards = latest.querySelector(".holdem-hole.holdem-hole--checked");
      expect(latest.classList).toContain("holdem-seat--checked");
      expect(latest.className).not.toContain("holdem-check-tap");
      expect(cards?.classList).toContain(
        "motion-safe:animate-[holdem-check-tap_280ms_var(--ease-out)]",
      );
      expect(refreshed.classList).not.toContain("holdem-seat--checked");
      expect(refreshed.className).not.toContain("holdem-check-tap");
      expect(refreshed.querySelector(".holdem-hole--checked")).toBeNull();
      expect(refreshed.querySelector(".holdem-hole")?.className).not.toContain("holdem-check-tap");
    });

    it.each([
      [{ type: "call" }, "toss", "var(--duration-slow)"],
      [{ type: "bet", amount: 40 }, "toss", "var(--duration-slow)"],
      [{ type: "raise", amount: 80 }, "toss", "var(--duration-slow)"],
      [{ type: "all-in" }, "shove", "340ms"],
    ] satisfies [PlayerAction, string, string][])(
      "animates chips once for %j and restores the static pill",
      (action, motion, duration) => {
        const { latest, refreshed } = renderAction(action.type === "bet" ? flop : match, action);
        const chip = latest.querySelector(".holdem-commitment");
        expect(chip?.classList).toContain(`holdem-commitment--${motion}`);
        expect(chip?.classList).toContain(
          `motion-safe:animate-[holdem-chip-${motion}-${direction}_${duration}_var(--ease-out)_both]`,
        );
        const danger = ".border-danger.bg-danger-surface.font-bold.text-danger";
        const neutral = ".border-line.bg-panel.font-semibold";
        expect(chip?.matches(danger)).toBe(action.type === "all-in");
        expect(chip?.matches(neutral)).toBe(action.type !== "all-in");

        const resting = refreshed.querySelector(".holdem-commitment");
        expect(resting?.textContent).toBe(chip?.textContent);
        expect(resting?.matches(neutral)).toBe(true);
        expect(resting?.className).not.toMatch(/holdem-commitment--|animate-|danger/u);
      },
    );
  });

  it("shows the fold callout once and keeps only the folded state on refresh", () => {
    const ko = getHoldemLabels("ko");
    const view = projectTableView(applyAction(table, { type: "fold" }), "A");
    const seat = view.seats.find(({ hasFolded }) => hasFolded);
    expect.assert(seat);

    const action = describeTableTransition(projectTableView(table, "A"), view, normal);
    const latest = renderSeat(seat, view, ko, new Set(), action);
    expect(latest.querySelector('[data-testid="holdem-action-callout"]')?.textContent).toBe("폴드");

    const refresh = describeTableTransition(view, view, normal);
    expect(refresh.seatLastActions.get(seat.id)?.action.type).toBe("fold");
    const refreshed = renderSeat(seat, view, ko, new Set(), refresh);
    expect(refreshed.querySelector(".holdem-callout--persisted")).toBeNull();
    expect(refreshed.querySelector(".holdem-seat-state")?.textContent).toBe("폴드");
  });

  it("keeps the street action on refresh and clears it with the bet on the next street", () => {
    const called = applyAction(match, { type: "call" });
    const view = projectTableView(called, "B");
    const transition = describeTableTransition(view, view, normal);
    const actor = renderSeat(view.seats[0], view, labels, new Set(), transition);
    const pill = actor.querySelector(".holdem-callout.holdem-callout--persisted");

    expectSeatLabel(pill, "leading-tight");
    expect(pill?.textContent).toBe("Call 10");
    expect(
      pill?.matches(
        ".rounded-full.border.border-line-strong.bg-panel.font-semibold.text-ink-muted",
      ),
    ).toBe(true);
    expect(pill?.className).not.toContain("holdem-callout-pop");
    expect(pill?.hasAttribute("data-testid")).toBe(false);
    expect(actor.classList).not.toContain("holdem-seat--acted");
    expect(actor.querySelector(".holdem-commitment")?.textContent).toBe("Bet 20");

    const flop = projectTableView(applyAction(called, { type: "check" }), "B");
    const next = describeTableTransition(view, flop, normal);
    const refreshed = renderSeat(flop.seats[0], flop, labels, new Set(), next);
    expect(refreshed.querySelector(".holdem-callout, .holdem-commitment")).toBeNull();
  });

  it("hides the last action while an opponent thinks but keeps it on the viewer's turn", () => {
    const called = applyAction(match, { type: "call" });
    const raised = applyAction(called, { type: "raise", amount: 80 });

    function renderActiveSeat(viewerId: string) {
      const view = projectTableView(raised, viewerId);
      const transition = describeTableTransition(projectTableView(called, viewerId), view, normal);
      return renderSeat(view.seats[0], view, labels, new Set(), transition);
    }

    const viewer = renderActiveSeat("A");
    const opponent = renderActiveSeat("B");

    expect(viewer.classList).toContain("holdem-seat--active");
    expect(viewer.querySelector(".holdem-callout--persisted")?.textContent).toBe("Call 10");
    expect(viewer.querySelector(".holdem-thinking")).toBeNull();
    expect(opponent.classList).toContain("holdem-seat--active");
    expect(opponent.querySelector(".holdem-thinking")).not.toBeNull();
    expect(opponent.querySelector(".holdem-callout")).toBeNull();
  });

  it.each([
    [{ type: "raise", amount: 80 }, "Raise 80", false],
    [{ type: "all-in" }, "All-in 990", true],
  ] satisfies [PlayerAction, string, boolean][])(
    "shows %j only on the acting seat",
    (action, text, isAllIn) => {
      const view = projectTableView(applyAction(match, action), "B");
      const transition = describeTableTransition(opening, view, normal);
      const actor = renderSeat(view.seats[0], view, labels, new Set(), transition);
      const viewer = renderSeat(view.seats[1], view, labels, new Set(), transition);

      expect(actor.classList).toContain("holdem-seat--acted");
      const blind = viewer.querySelector(".holdem-commitment");
      expect(blind?.textContent).toBe("Bet 20");
      expect(blind?.className).not.toContain("animate-");
      const callout = actor.querySelector('.holdem-callout[data-testid="holdem-action-callout"]');
      expect(actor.querySelector(".holdem-callout--persisted")).toBeNull();
      expect(callout?.childElementCount).toBe(0);
      expectSeatLabel(callout, "leading-tight");
      expect(callout?.textContent).toBe(text);
      expect(callout?.classList.contains("holdem-callout--allin")).toBe(isAllIn);
      expect(callout?.classList.contains("bg-ink")).toBe(!isAllIn);
      expect(callout?.classList.contains("bg-danger")).toBe(isAllIn);
      expect(callout?.classList.contains("border-danger")).toBe(isAllIn);
      expect(callout?.classList.contains("ring-danger")).toBe(isAllIn);
      expect(actor.querySelector(".holdem-seat-state.text-danger") !== null).toBe(isAllIn);
      expect(callout?.classList).toContain(
        "motion-safe:animate-[holdem-callout-pop_var(--duration-normal)_var(--ease-out)_both]",
      );
      expect(actor.querySelector(".holdem-stack--changed")?.classList).toContain(
        "motion-safe:animate-[holdem-value-pulse_var(--duration-slow)_var(--ease-out)]",
      );
      expect(
        viewer.querySelector(".holdem-callout, .holdem-thinking, .holdem-stack--changed"),
      ).toBeNull();
    },
  );
});
