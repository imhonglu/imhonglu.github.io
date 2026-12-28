// @vitest-environment happy-dom
// cspell:words preflop
import { describe, expect, it } from "vitest";

import { HOLDEM_PACING_PROFILES } from "../constants/pacing.ts";
import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import type { SeatTableView } from "../types/game.ts";
import { describeTableTransition } from "./describe-table-transition.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";
import { HoldemBoard } from "./holdem-board.ts";

const match = createMatch(
  [
    { id: "a", name: "Alice", kind: "human" },
    { id: "b", name: "Bob", kind: "human" },
  ],
  undefined,
  () => 0.5,
);
const opening = projectTableView(match, "a");
const flop = projectTableView(
  applyAction(applyAction(match, { type: "call" }), { type: "check" }),
  "a",
);
const labels = getHoldemLabels("en");

function transition(previous: SeatTableView | null, view: SeatTableView) {
  return describeTableTransition(previous, view, HOLDEM_PACING_PROFILES.normal);
}

describe("HoldemBoard", () => {
  it("모바일에서 상대 좌석이 줄을 바꿀 수 있도록 테이블과 좌석 간격을 맞춘다", () => {
    const board = new HoldemBoard();
    const opponents = board.element.querySelector(".holdem-opponents");

    expect(board.element.classList).toContain("gap-2");
    expect(board.element.classList).toContain("max-sm:gap-3");
    expect(opponents?.classList).toContain("flex-wrap");
    expect(opponents?.classList).toContain("gap-3");
    expect(opponents?.classList).toContain("max-sm:gap-2");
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

  it("정산 화면을 복원하면 승자와 수령액만 표시하고 공개 연출을 반복하지 않는다", () => {
    const board = new HoldemBoard();
    board.setLocale(labels);
    const shoved = applyAction(match, { type: "all-in" });
    const previous = projectTableView(shoved, "a");
    const showdown = projectTableView(applyAction(shoved, { type: "call" }), "a");
    board.render(showdown, previous, transition(previous, showdown), labels);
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
    const winners = board.element.querySelectorAll<HTMLElement>(".holdem-card--winner");
    expect(winners).toHaveLength(5);

    for (const card of winners) {
      expect(card.style.animationName).toBe("none");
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
    expect(status?.classList).toContain("[&.holdem-status--your-turn]:w-fit");
    expect(status?.textContent).toBe("Reconnecting");
    expect(status?.classList).not.toContain("holdem-status--your-turn");
    const pot = board.element.querySelector('button[data-testid="holdem-pot"]');
    expect(pot?.getAttribute("data-term")).toBe("table:pot");
    expect(pot?.classList).toContain("holdem-pot--pulse");
    expect(pot?.classList).toContain("text-2xl/tight");
    expect(pot?.classList).toContain("max-sm:text-xl/tight");
    expect(pot?.classList).toContain("max-sm:mt-4");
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
    expect(status?.textContent).toBe(labels.yourTurn);
    expect(status?.classList).toContain("holdem-status--your-turn");
  });
});
