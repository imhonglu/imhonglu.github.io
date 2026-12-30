// @vitest-environment happy-dom
// cspell:words preflop
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { HOLDEM_PACING_PROFILES } from "../constants/pacing.ts";
import { analyzeHandHint } from "../engine/analyze-hand-hint.ts";
import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import type { Card } from "../types/card.ts";
import type { SeatSetup, SeatTableView } from "../types/game.ts";
import * as cardRenderer from "./create-card-element.ts";
import { describeTableTransition, type TableTransition } from "./describe-table-transition.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";
import { HoldemBoard } from "./holdem-board.ts";
import * as seatRenderer from "./render-seat.ts";

const match = createMatch(
  [
    { id: "a", name: "Alice", kind: "human" },
    { id: "b", name: "Bob", kind: "human" },
  ],
  undefined,
  () => 0.5,
);
const opening = projectTableView(match, "a");
const shoved = applyAction(match, { type: "all-in" });
const beforeShowdown = projectTableView(shoved, "a");
const showdown = projectTableView(applyAction(shoved, { type: "call" }), "a");
const flop = projectTableView(
  applyAction(applyAction(match, { type: "call" }), { type: "check" }),
  "a",
);
const labels = getHoldemLabels("en");

function transition(previous: SeatTableView | null, view: SeatTableView) {
  return describeTableTransition(previous, view, HOLDEM_PACING_PROFILES.normal);
}

function createTable(playerCount: number) {
  const seats = Array.from({ length: playerCount }, (_, index): SeatSetup => ({
    id: String(index),
    name: `Player ${index}`,
    kind: "human",
  }));

  return createMatch(seats, undefined, () => 0.5);
}

describe("HoldemBoard", () => {
  it("직속 자식 네 개를 그대로 두고 데스크톱에서만 그 뒤에 타원형 레일을 그린다", () => {
    const { element } = new HoldemBoard();

    for (const name of [
      "relative",
      "overflow-hidden",
      "md:before:pointer-events-none",
      "md:before:absolute",
      "md:before:inset-x-10",
      "md:before:inset-y-11",
      "md:before:rounded-full",
      "md:before:border",
      "md:before:border-line-strong/60",
      "md:before:bg-canvas/40",
      "md:before:content-['']",
    ]) {
      expect(element.classList).toContain(name);
    }

    const sections = ["holdem-table-meta", "holdem-opponents", "holdem-center", "holdem-player"];
    expect(element.children).toHaveLength(sections.length);

    for (const [index, name] of sections.entries()) {
      const section = element.children[index];
      expect(section.classList).toContain(name);
      expect(section.classList).toContain("relative");
      expect(section.classList).toContain("z-[1]");
    }

    expect(element.querySelector(".holdem-player")?.classList).toContain("max-w-102");
  });

  const end = ["md:translate-y-4", "translate-y-1.5"];
  const outer = ["md:translate-y-6", "sm:translate-y-2"];
  const inner = ["md:translate-y-2", "sm:translate-y-1"];

  it.each([
    { players: 2, offsets: [[]] },
    { players: 3, offsets: [end, end] },
    { players: 4, offsets: [end, [], end] },
    { players: 5, offsets: [outer, inner, inner, outer] },
    { players: 6, offsets: [outer, inner, [], inner, outer] },
  ])(
    "$players인 테이블에서 640~767px에도 기본 아치 배치를 유지하고 md부터 큰 화면용 배치를 적용한다",
    ({ players, offsets }) => {
      const board = new HoldemBoard();
      board.render(projectTableView(createTable(players), "1"), null, null, labels);
      const seats = board.element.querySelectorAll(".holdem-opponents > .holdem-seat");
      const translations = Array.from(seats, (seat) =>
        [...seat.classList].filter((name) => name.includes("translate-y-")).sort(),
      );

      expect(translations).toEqual(offsets);
    },
  );

  it("정산 중 이름이 바뀐 상대 좌석만 교체하고 아치의 높이를 유지한다", () => {
    const board = new HoldemBoard();
    const folded = applyAction(createTable(3), { type: "fold" });
    const settled = projectTableView(applyAction(folded, { type: "fold" }), "1");
    board.render(settled, null, null, labels);
    const opponents = board.element.querySelector(".holdem-opponents");
    expect.assert(opponents);
    const [first, second] = opponents.children;
    const seats = settled.seats.map((seat) => (seat.id === "0" ? { ...seat, name: "Bob" } : seat));

    expect(board.refreshSettledSeats(settled, { ...settled, seats }, labels)).toBe(true);
    expect(opponents.firstElementChild).not.toBe(first);
    expect(opponents.firstElementChild?.querySelector(".holdem-name")?.textContent).toBe("Bob");
    expect(opponents.lastElementChild).toBe(second);

    for (const name of end) {
      expect(opponents.firstElementChild?.classList).toContain(name);
    }
  });

  it("모바일에서 상대 좌석이 줄을 바꿀 수 있도록 테이블과 좌석 간격을 맞춘다", () => {
    const board = new HoldemBoard();
    const opponents = board.element.querySelector(".holdem-opponents");

    expect(board.element.classList).toContain("gap-2");
    expect(board.element.classList).toContain("max-sm:gap-2");
    expect(board.element.classList).toContain("max-sm:py-2");
    expect(opponents?.classList).toContain("flex-wrap");
    expect(opponents?.classList).toContain("gap-3");
    expect(opponents?.classList).toContain("max-sm:gap-2");
    expect(opponents?.classList).toContain("w-full");
    expect(opponents?.classList).toContain("max-w-224");
    expect(opponents?.classList).toContain("justify-self-center");
    expect(opponents?.classList).toContain("pb-2");
    expect(opponents?.classList).toContain("max-sm:pb-1");
  });

  it("인원, 핸드 번호, 블라인드를 순서대로 표시하고 인원과 언어가 바뀌어도 노드를 유지한다", () => {
    const board = new HoldemBoard();
    board.setLocale(labels);
    board.render(opening, null, transition(null, opening), labels);
    expect(board.element.classList).toContain("grid-rows-[auto_auto_1fr_auto]");
    expect(board.element.childElementCount).toBe(4);
    const meta = board.element.firstElementChild;
    expect.assert(meta);
    expect(meta.classList).toContain("holdem-table-meta");
    expect(meta.nextElementSibling?.classList).toContain("holdem-opponents");
    const seats = meta.querySelector("span.holdem-table-seats");
    const separators = meta.querySelectorAll('span[aria-hidden="true"]');
    const hand = meta.querySelector("span.holdem-hand");
    const blinds = meta.querySelector<HTMLButtonElement>("button.holdem-blinds");
    expect.assert(seats);
    expect.assert(hand);
    expect.assert(blinds);
    expect(Array.from(meta.children)).toEqual([seats, separators[0], hand, separators[1], blinds]);
    expect(Array.from(separators, (separator) => separator.textContent)).toEqual(["·", "·"]);
    expect(seats.textContent).toBe("2P");
    expect(hand.textContent).toBe("Hand #1");
    expect(blinds.textContent).toBe("Blinds 10/20");
    expect(blinds.dataset.term).toBe("table:blinds");
    expect(blinds.dataset.focusKey).toBe("table:blinds");

    const sixPlayerMatch = createMatch(
      ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, name: id, kind: "human" })),
      undefined,
      () => 0.5,
    );
    const next = {
      ...projectTableView(sixPlayerMatch, "a"),
      handNumber: 2,
      config: { ...opening.config, smallBlind: 25, bigBlind: 50 },
    };
    const ko = getHoldemLabels("ko");
    board.setLocale(ko);
    board.render(next, opening, null, ko);
    expect(board.element.firstElementChild).toBe(meta);
    expect(meta.firstElementChild).toBe(seats);
    expect(seats.textContent).toBe("6P");
    expect(meta.querySelector(".holdem-hand")).toBe(hand);
    expect(meta.querySelector(".holdem-blinds")).toBe(blinds);
    expect(hand.textContent).toBe("핸드 #2");
    expect(blinds.textContent).toBe("블라인드 25/50");
  });

  it("모바일에서 비활성 단계만 도트로 줄여 현재 단계와 팟을 한 줄에 놓는다", () => {
    const board = new HoldemBoard();
    board.setLocale(labels);
    board.render(flop, null, null, labels);
    const summary = board.element.querySelector(".holdem-streets + .holdem-pot")?.parentElement;

    for (const name of ["flex", "flex-wrap", "justify-center", "max-sm:gap-2"]) {
      expect(summary?.classList).toContain(name);
    }

    expect(summary?.classList).not.toContain("max-lg:contents");
    const steps = Array.from(board.element.querySelectorAll(".holdem-streets > button"));
    const { preflop, turn, river, showdown } = labels.streets;
    const labelsWith = (name: string) =>
      steps
        .filter(({ classList }) => classList.contains(name))
        .map((step) => step.getAttribute("aria-label"));
    expect(steps).toHaveLength(5);
    expect(labelsWith("max-sm:size-2")).toEqual([preflop, turn, river, showdown]);
    expect(labelsWith("max-sm:text-[0px]")).toEqual([preflop, turn, river, showdown]);
    expect(labelsWith("max-sm:bg-ink")).toEqual([preflop]);
    expect(labelsWith("max-sm:bg-line-strong")).toEqual([turn, river, showdown]);

    expect(labelsWith("max-sm:pointer-events-none")).toEqual([preflop, turn, river, showdown]);
    expect(labelsWith("max-sm:after:-inset-y-2.5")).toEqual([labels.streets.flop]);
    expect(labelsWith("max-sm:after:-inset-x-1")).toEqual([labels.streets.flop]);
    expect(
      steps
        .filter((step) => step.className.includes("max-sm:after:"))
        .map((step) => step.textContent),
    ).toEqual([labels.streets.flop]);

    // 용어 버튼의 최소 크기가 남으면 도트가 다시 늘어나므로 현재 단계에만 적용합니다.
    expect(labelsWith("max-sm:min-h-6")).toEqual([labels.streets.flop]);
    expect(labelsWith("max-sm:min-w-9")).toEqual([labels.streets.flop]);
    expect(labelsWith("max-sm:px-2")).toEqual([labels.streets.flop]);
    expect(board.element.querySelector('[aria-current="step"]')?.textContent).toBe(
      labels.streets.flop,
    );
  });

  it("내 차례에만 테이블 테두리와 안쪽 링, 타원형 펠트를 강조한다", () => {
    const board = new HoldemBoard();
    const { classList } = board.element;
    expect(classList).toContain("holdem-table");

    for (const name of [
      "[&.holdem-table--your-turn]:border-caution",
      "[&.holdem-table--your-turn]:inset-ring-2",
      "[&.holdem-table--your-turn]:inset-ring-caution/25",
      "md:[&.holdem-table--your-turn]:before:border-caution/50",
      "motion-reduce:transition-none",
      "md:motion-reduce:before:transition-none",
    ]) {
      expect(classList).toContain(name);
    }

    for (const view of [beforeShowdown, showdown, projectTableView(match, null)]) {
      board.render(opening, null, null, labels);
      expect(classList).toContain("holdem-table--your-turn");
      board.render(view, opening, null, labels);
      expect(classList).not.toContain("holdem-table--your-turn");
    }
  });

  it("모든 화면에서 차례 안내는 스크린 리더에만 제공하고 경고와 정산 결과는 표시한다", () => {
    const board = new HoldemBoard();
    board.setLocale(labels);
    board.render(opening, null, null, labels);
    const slot = board.element.querySelector(
      ".holdem-center > .holdem-board + .holdem-status-slot",
    );
    expect.assert(slot);
    expect(slot.classList).toContain("min-h-8.5");
    expect(slot.classList).toContain("max-sm:min-h-0");
    const status = slot.querySelector('.holdem-status[role="status"]');
    expect.assert(status);
    expect(status.classList).toContain("[&.holdem-status--routine]:sr-only");
    expect(status.classList).toContain("[&.holdem-status--routine]:min-h-0");
    expect(status.classList).not.toContain("[&.holdem-status--routine]:hidden");
    expect(status.textContent).toBe(labels.yourTurn);
    expect(status.classList).toContain("holdem-status--routine");

    board.render(opening, opening, null, labels, { statusMessage: "Reconnecting" });
    expect(board.element.classList).toContain("holdem-table--your-turn");
    expect(status.textContent).toBe("Reconnecting");
    expect(status.classList).not.toContain("holdem-status--routine");

    const opponentTurn = projectTableView(applyAction(match, { type: "call" }), "a");
    board.render(opponentTurn, opening, null, labels);
    expect(status.textContent).toBe("To act - Bob");
    expect(status.classList).toContain("holdem-status--routine");

    const settled = projectTableView(applyAction(match, { type: "fold" }), "a");
    board.render(settled, opening, null, labels);
    expect(status.textContent).toBe("Winner - Bob");
    expect(status.classList).toContain("holdem-status--settled");
    expect(status.classList).not.toContain("holdem-status--routine");
  });

  it("스트리트가 바뀔 때만 현재 단계에 펄스를 적용하고 번역해도 같은 버튼을 유지한다", () => {
    const board = new HoldemBoard();
    board.setLocale(labels);
    board.render(opening, null, transition(null, opening), labels);
    const steps = board.element.querySelector(".holdem-streets");
    expect.assert(steps);

    for (const name of ["rounded-lg", "border", "p-[calc(0.25rem-1px)]"]) {
      expect(steps.classList).toContain(name);
    }

    expect(steps.children).toHaveLength(5);

    for (const step of steps.children) {
      expect(step.classList).toContain("rounded-sm");
      expect(step.classList).toContain("px-2");
    }

    const current = steps.querySelector('[data-term="street:flop"]');
    expect.assert(current);
    expect(current.classList).toContain("decoration-1");
    expect(current.classList).toContain("underline-offset-4");
    expect(steps.querySelector(".holdem-street--changed")).toBeNull();
    board.render(flop, opening, transition(opening, flop), labels);
    expect(steps.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
    expect(steps.querySelector(".holdem-street--changed")).toBe(current);
    expect(current.getAttribute("aria-current")).toBe("step");
    expect(current.classList).not.toContain("underline");
    expect(current.getAttribute("data-testid")).toBe("holdem-street");
    const ko = getHoldemLabels("ko");
    board.setLocale(ko);
    board.render(flop, flop, transition(flop, flop), ko);
    expect(steps.querySelector('[aria-current="step"]')).toBe(current);
    expect(current.textContent).toBe(ko.streets.flop);
    expect(current.getAttribute("aria-label")).toBe(ko.streets.flop);
    expect(steps.querySelector(".holdem-street--changed")).toBeNull();
  });

  it("빈 슬롯 다섯 개 중 새 공용 카드만 시간차를 두고 공개한다", () => {
    const board = new HoldemBoard();
    board.setLocale(labels);
    board.render(opening, null, transition(null, opening), labels);
    const cards = board.element.querySelector(".holdem-board");
    expect.assert(cards);
    expect(cards.querySelectorAll(".holdem-empty-card")).toHaveLength(5);
    board.render(flop, opening, transition(opening, flop), labels);
    expect(cards.children).toHaveLength(5);
    expect(cards.querySelectorAll(".holdem-empty-card")).toHaveLength(2);
    const dealt = cards.querySelectorAll<HTMLElement>(".holdem-card--dealt");
    expect(Array.from(dealt, (card) => card.style.getPropertyValue("--deal-delay"))).toEqual([
      "0ms",
      "110ms",
      "220ms",
    ]);
    board.render(flop, flop, transition(flop, flop), labels);
    expect(cards.querySelector(".holdem-card--dealt")).toBeNull();
  });

  it("힌트와 언어를 바꿔도 현재 스트리트의 마지막 행동만 남기고 콜아웃을 반복하지 않는다", () => {
    const board = new HoldemBoard();
    const called = projectTableView(applyAction(match, { type: "call" }), "a");
    board.render(called, opening, transition(opening, called), labels);
    expect(board.element.querySelector(".holdem-seat--acted")).not.toBeNull();

    const ko = getHoldemLabels("ko");
    const hint = analyzeHandHint(called.seats[0].holeCards, called.communityCards);
    board.setLocale(ko);
    board.render(called, called, null, ko, { hint });

    const action = board.element.querySelector(".holdem-player .holdem-callout--persisted");
    expect(action?.textContent).toBe(`${ko.actions.call} 10`);
    expect(
      board.element.querySelector('.holdem-seat--acted, [data-testid="holdem-action-callout"]'),
    ).toBeNull();
    expect(board.element.querySelector(".holdem-pot--pulse")).toBeNull();

    board.render(flop, called, null, ko);
    expect(board.element.querySelector(".holdem-callout--persisted")).toBeNull();
  });

  it("새 매치의 첫 핸드가 이전 매치의 첫 핸드보다 강해도 승급을 표시하지 않는다", () => {
    const board = new HoldemBoard();

    function firstHand(holeCards: readonly Card[]): SeatTableView {
      const seats = opening.seats.map((seat) => (seat.id === "a" ? { ...seat, holeCards } : seat));

      return { ...opening, seats, handNumber: 1 };
    }

    const previous = firstHand([
      { rank: 7, suit: "hearts" },
      { rank: 12, suit: "clubs" },
    ]);
    const next = firstHand([
      { rank: 9, suit: "hearts" },
      { rank: 9, suit: "clubs" },
    ]);
    board.render(previous, null, transition(null, previous), labels, {
      hint: analyzeHandHint(previous.seats[0].holeCards, []),
    });
    expect(board.element.querySelector('.holdem-hand-badge[data-hand-tier="0"]')).not.toBeNull();

    const timing = describeTableTransition(previous, next, HOLDEM_PACING_PROFILES.normal, {
      isNewHandForced: true,
    });
    board.render(next, previous, timing, labels, {
      hint: analyzeHandHint(next.seats[0].holeCards, []),
    });
    const badge = board.element.querySelector('.holdem-hand-badge[data-hand-tier="1"]');
    expect.assert(badge);
    expect(badge.classList).not.toContain("holdem-hand-badge--upgraded");
  });

  it("내 좌석에 족보 강도와 승급 여부를 전달하고 힌트 공용 카드에만 같은 티어를 전달한다", () => {
    const renderSeat = vi.spyOn(seatRenderer, "renderSeat");
    onTestFinished(() => renderSeat.mockRestore());
    const createCard = vi.spyOn(cardRenderer, "createCardElement");
    onTestFinished(() => createCard.mockRestore());
    const board = new HoldemBoard();
    const holeCards = [
      { rank: 7, suit: "hearts" },
      { rank: 12, suit: "clubs" },
    ] as const;
    const seats = flop.seats.map((seat) => (seat.id === "a" ? { ...seat, holeCards } : seat));
    const pair: SeatTableView = {
      ...flop,
      seats,
      communityCards: [
        { rank: 7, suit: "clubs" },
        { rank: 3, suit: "diamonds" },
        { rank: 6, suit: "spades" },
      ],
    };
    const trips: SeatTableView = {
      ...pair,
      street: "turn",
      communityCards: [...pair.communityCards, { rank: 7, suit: "spades" }],
    };
    const fullHouse: SeatTableView = {
      ...trips,
      street: "river",
      communityCards: [...trips.communityCards, { rank: 3, suit: "clubs" }],
    };

    function render(
      view: SeatTableView,
      previous: SeatTableView | null,
      timing: TableTransition | null = transition(previous, view),
    ) {
      renderSeat.mockClear();
      createCard.mockClear();
      const hint = analyzeHandHint(holeCards, view.communityCards);
      board.render(view, previous, timing, labels, { hint });

      return renderSeat.mock.calls.find(([seat]) => seat.id === "a")?.[5];
    }

    const start = {
      ...opening,
      seats: opening.seats.map((seat) => (seat.id === "a" ? { ...seat, holeCards } : seat)),
    };
    expect(render(start, null)).toMatchObject({ handTier: 0, handPips: 1, isTierUpgraded: false });
    expect(render(pair, start)).toMatchObject({ handTier: 1, handPips: 2, isTierUpgraded: true });
    expect(render(trips, pair)).toMatchObject({ handTier: 2, handPips: 4, isTierUpgraded: true });
    const hintedBoardCards = createCard.mock.calls.filter(
      ([card, options]) =>
        card !== null && trips.communityCards.includes(card) && options?.hintTier !== undefined,
    );
    expect(hintedBoardCards).toEqual([
      [trips.communityCards[0], expect.objectContaining({ presentation: "hint", hintTier: 2 })],
    ]);
    expect(render(fullHouse, trips)).toMatchObject({
      handTier: 3,
      handPips: 5,
      isTierUpgraded: true,
    });
    expect(render(fullHouse, fullHouse)?.isTierUpgraded).toBe(false);

    const nextPair = { ...pair, handNumber: 2 };
    const nextTrips = { ...trips, handNumber: 2 };
    expect(render(nextPair, fullHouse)?.isTierUpgraded).toBe(false);
    expect(render(nextTrips, nextPair, null)?.isTierUpgraded).toBe(false);
    expect(render({ ...fullHouse, handNumber: 3 }, nextTrips)?.isTierUpgraded).toBe(false);
  });

  it("정산 화면을 복원하면 쇼다운 연출을 반복하지 않고 패배한 카드의 탈색을 유지한다", () => {
    const board = new HoldemBoard();
    board.setLocale(labels);
    board.render(showdown, beforeShowdown, transition(beforeShowdown, showdown), labels);
    const status = board.element.querySelector<HTMLElement>('[role="status"]');
    expect.assert(status);
    expect(status.style.getPropertyValue("--settle-delay")).toBe("2300ms");
    expect(status.textContent).toContain("Bob");
    expect(board.element.querySelector(".holdem-pot")?.textContent).toBe("Pot 2000");
    board.render(showdown, showdown, null, labels);
    expect(status.classList).toContain("holdem-status--settled");
    expect(status.style.getPropertyValue("--settle-delay")).toBe("");
    expect(status.style.animationName).toBe("none");
    expect(board.element.querySelector(".holdem-card--dealt, .holdem-card--reveal")).toBeNull();

    for (const [selector, count] of [
      [".holdem-seat--winner", 1],
      [".holdem-card--winner", 5],
      [".holdem-winnings", 1],
      [".holdem-showdown-hand", 2],
      [".holdem-card--showdown-up", 2],
      [".holdem-card--showdown-down", 2],
      [".holdem-card--loser", 2],
    ] as const) {
      const nodes = board.element.querySelectorAll<HTMLElement>(selector);
      expect(nodes).toHaveLength(count);

      for (const node of nodes) {
        expect(node.style.animationName).toBe("none");
      }
    }

    for (const card of board.element.querySelectorAll(".holdem-card--loser")) {
      expect(card.classList).toContain("opacity-55");
      expect(card.classList).toContain("grayscale-[45%]");
    }
  });

  it("정산 도중 교체한 좌석은 쇼다운 연출을 반복하지 않고 최종 상태를 바로 표시한다", () => {
    const board = new HoldemBoard();
    board.render(showdown, beforeShowdown, transition(beforeShowdown, showdown), labels);
    const renamed = {
      ...showdown,
      seats: showdown.seats.map((seat) => ({ ...seat, name: `${seat.name} 2` })),
    };

    expect(board.refreshSettledSeats(showdown, renamed, labels)).toBe(true);
    expect(board.element.querySelector(".holdem-seat .holdem-card--reveal")).toBeNull();

    for (const [selector, count] of [
      [".holdem-seat", 2],
      [".holdem-seat--winner", 1],
      [".holdem-winnings", 1],
      [".holdem-showdown-hand", 2],
      [".holdem-card--showdown-up", 2],
      [".holdem-card--showdown-down", 2],
      [".holdem-card--loser", 2],
    ] as const) {
      const nodes = board.element.querySelectorAll<HTMLElement>(selector);
      expect(nodes).toHaveLength(count);

      for (const node of nodes) {
        expect(node.style.getPropertyValue("--settle-delay")).toBe("");
        expect(node.style.animationName).toBe("none");
      }
    }

    for (const card of board.element.querySelectorAll(".holdem-card--loser")) {
      expect(card.classList).toContain("opacity-55");
      expect(card.classList).toContain("grayscale-[45%]");
    }
  });

  it("팟이 변하면 금액을 강조하고 사이드 팟과 경고가 사라지면 내 차례를 다시 표시한다", () => {
    const board = new HoldemBoard();
    board.setLocale(labels);
    const view = {
      ...opening,
      pot: 240,
      sidePots: [
        { amount: 180, eligibleSeatIds: ["a", "b"] },
        { amount: 60, eligibleSeatIds: ["a"] },
      ],
    };
    board.render(view, opening, transition(opening, view), labels, {
      statusMessage: "Reconnecting",
    });
    const status = board.element.querySelector('[role="status"]');
    expect(status?.classList).toContain("rounded-md");
    expect(status?.classList).toContain("max-w-92");
    expect(status?.textContent).toBe("Reconnecting");
    expect(status?.classList).not.toContain("holdem-status--routine");
    const pot = board.element.querySelector('button[data-testid="holdem-pot"]');
    expect(pot?.getAttribute("data-term")).toBe("table:pot");
    expect(pot?.classList).toContain("holdem-pot--pulse");
    expect(pot?.classList).toContain("text-2xl/tight");
    expect(pot?.classList).toContain("max-sm:text-lg/tight");
    expect(pot?.classList).not.toContain("max-sm:mt-4");
    expect(pot?.textContent).toBe("Pot 240");
    const shares = board.element.querySelectorAll<HTMLButtonElement>(".holdem-pot-share");
    expect(
      Array.from(shares, (share) => [
        share.dataset.term,
        share.dataset.focusKey,
        share.textContent,
      ]),
    ).toEqual([
      ["table:main-pot", "pot-share:0", `${labels.mainPot} 180`],
      ["table:side-pot", "pot-share:1", `${labels.sidePot} 1 60`],
    ]);
    expect(shares.item(1).classList).toContain("rounded-full");

    for (const term of [pot, ...shares]) {
      expect(term?.classList).toContain("decoration-dotted");
      expect(term?.classList).toContain("decoration-1");
      expect(term?.classList).toContain("underline-offset-4");
      expect(term?.classList).toContain("hover:decoration-current");
      expect(term?.classList).toContain("focus-visible:decoration-current");
    }

    const single = { ...view, sidePots: [] };
    board.render(single, view, transition(view, single), labels);
    expect(board.element.querySelector(".holdem-pot-share, .holdem-pot--pulse")).toBeNull();
    const pots = board.element.querySelector(".holdem-pots");
    expect(pots?.childNodes).toHaveLength(0);
    expect(pots?.classList).toContain("h-6");
    expect(pots?.classList).toContain("max-sm:h-auto");
    expect(pots?.classList).toContain("max-sm:empty:hidden");
    expect(status?.textContent).toBe(labels.yourTurn);
    expect(status?.classList).toContain("holdem-status--routine");
  });
});
