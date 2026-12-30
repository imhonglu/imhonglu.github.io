// @vitest-environment happy-dom
// cspell:words allin
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { HOLDEM_PACING_PROFILES } from "../constants/pacing.ts";
import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import type { SeatTableView } from "../types/game.ts";
import { describeTableTransition } from "./describe-table-transition.ts";
import { HoldemVignette, type HoldemVignetteSyncInput } from "./holdem-vignette.ts";

const match = createMatch(
  [
    { id: "A", name: "Alice", kind: "human" },
    { id: "B", name: "Bob", kind: "human" },
  ],
  undefined,
  () => 0.5,
);
const shoved = applyAction(match, { type: "all-in" });
const showdown = applyAction(shoved, { type: "call" });
const waiting = projectTableView(match, "B");
const myTurn = projectTableView(shoved, "B");
const matchWin = projectTableView(showdown, "B");
const win = { ...matchWin, matchWinnerId: null };
const beforeLoss = projectTableView(shoved, "A");
const eliminated = projectTableView(showdown, "A");
const loss = {
  ...eliminated,
  matchWinnerId: null,
  seats: eliminated.seats.map((seat) => (seat.id === "A" ? { ...seat, stack: 100 } : seat)),
};

/** 같은 좌석에서 본 두 화면 사이의 전환을 준비합니다. */
function input(previous: SeatTableView | null, view: SeatTableView): HoldemVignetteSyncInput {
  return {
    view,
    transition: describeTableTransition(previous, view, HOLDEM_PACING_PROFILES.normal),
    speed: "normal",
    isObscured: false,
  };
}

/** 테스트가 끝나면 신호를 중단해 비네트의 애니메이션 종료·취소 리스너를 해제합니다. */
function createVignette(now?: () => number) {
  const controller = new AbortController();
  onTestFinished(() => controller.abort());
  const vignette = new HoldemVignette({ signal: controller.signal, now });

  return { vignette, element: vignette.element, controller };
}

describe("HoldemVignette", () => {
  it("내 차례가 이어지는 동안 비네트를 표시하고 상대 차례에 숨긴다", () => {
    const { vignette, element } = createVignette();
    expect(vignette.isVisible).toBe(false);
    expect(element.getAttribute("aria-hidden")).toBe("true");

    vignette.sync(input(null, myTurn));
    expect(vignette.isVisible).toBe(true);
    expect(element.dataset.vignette).toBe("turn");

    vignette.sync(input(myTurn, myTurn));
    expect(element.dataset.vignette).toBe("turn");

    vignette.sync(input(null, waiting));
    expect(vignette.isVisible).toBe(false);
    expect(element.dataset.vignette).toBeUndefined();
  });

  it.each(["animationend", "animationcancel"])(
    "상대의 올인 연출에서 %s 이벤트를 받으면 내 차례 표시를 복원한다",
    (eventType) => {
      const { vignette, element } = createVignette();
      vignette.sync(input(waiting, myTurn));
      expect(element.dataset.vignette).toBe("all-in");

      element.dispatchEvent(new Event(eventType));
      expect(element.dataset.vignette).toBe("turn");
      expect(vignette.isVisible).toBe(true);
    },
  );

  it("연속 올인에서 이전 취소 이벤트를 무시하고 새 연출이 끝나면 내 차례를 복원한다", () => {
    const { vignette, element } = createVignette();
    const allIn = input(waiting, myTurn);
    vignette.sync(allIn);
    vignette.sync(allIn);

    Object.defineProperty(element, "getAnimations", {
      value: vi.fn<() => Pick<CSSAnimation, "animationName" | "playState">[]>(() => [
        { animationName: "holdem-vignette-allin", playState: "running" },
      ]),
    });

    element.dispatchEvent(new Event("animationcancel"));
    expect(element.dataset.vignette).toBe("all-in");

    element.dispatchEvent(new Event("animationend"));
    expect(element.dataset.vignette).toBe("turn");
  });

  it("자식 요소에서 전파된 이벤트는 올인 연출을 끝내지 않는다", () => {
    const { vignette, element } = createVignette();
    const child = document.createElement("span");
    element.append(child);
    vignette.sync(input(waiting, myTurn));

    child.dispatchEvent(new Event("animationcancel", { bubbles: true }));
    expect(element.dataset.vignette).toBe("all-in");
  });

  it.each(["holdem-vignette-allin", ""])(
    "다른 연출의 취소는 무시하고 애니메이션 이름이 '%s'인 종료 이벤트로 내 차례를 복원한다",
    (animationName) => {
      if (typeof AnimationEvent === "undefined") {
        vi.stubGlobal(
          "AnimationEvent",
          class extends Event {
            readonly animationName: string;

            constructor(type: string, init: AnimationEventInit) {
              super(type, init);
              this.animationName = init.animationName ?? "";
            }
          },
        );
        onTestFinished(() => {
          vi.unstubAllGlobals();
        });
      }

      const { vignette, element } = createVignette();
      vignette.sync(input(waiting, myTurn));
      element.dispatchEvent(
        new AnimationEvent("animationcancel", { animationName: "holdem-vignette-turn" }),
      );
      expect(element.dataset.vignette).toBe("all-in");

      element.dispatchEvent(new AnimationEvent("animationend", { animationName }));
      expect(element.dataset.vignette).toBe("turn");
    },
  );

  it.each([
    { view: win, state: "win" },
    { view: matchWin, state: "match-win" },
  ])("$state 연출이 끝나면 다시 기다리지 않고 승리 표시를 유지한다", ({ view, state }) => {
    const { vignette, element } = createVignette(() => 100);
    const result = input(myTurn, view);
    vignette.sync(result);
    expect(vignette.isVisible).toBe(true);
    expect(element.dataset.vignette).toBe(state);
    expect(element.style.getPropertyValue("--settle-delay")).toBe("2300ms");

    element.dispatchEvent(new Event("animationend"));
    expect(element.dataset.vignette).toBe(state);
    vignette.sync({ ...result, transition: null });
    expect(element.dataset.vignette).toBe(state);
    expect(element.style.getPropertyValue("--settle-delay")).toBe("");
  });

  it.each([
    { outcome: "패배", view: loss, eventType: "animationend" },
    { outcome: "패배", view: loss, eventType: "animationcancel" },
    { outcome: "탈락", view: eliminated, eventType: "animationend" },
  ])("$outcome 연출은 $eventType 이후 다시 표시하지 않는다", ({ view, eventType }) => {
    const { vignette, element } = createVignette(() => 100);
    const result = input(beforeLoss, view);
    vignette.sync(result);
    expect(element.dataset.vignette).toBe("loss");
    expect(element.style.getPropertyValue("--settle-delay")).toBe("2300ms");

    element.dispatchEvent(new Event(eventType));
    expect(vignette.isVisible).toBe(false);
    expect(element.dataset.vignette).toBeUndefined();
    expect(element.style.getPropertyValue("--settle-delay")).toBe("");
    vignette.sync({ ...result, transition: null });
    expect(element.dataset.vignette).toBeUndefined();
  });

  it("같은 승리 화면을 갱신한 뒤 취소 이벤트가 와도 오버레이를 닫으면 남은 시간만 기다린다", () => {
    let now = 1000;
    const { vignette, element } = createVignette(() => now);
    const result = input(myTurn, win);
    vignette.sync(result);
    now += 200;
    vignette.sync(input(win, win));
    element.dispatchEvent(new Event("animationcancel"));

    const restore = { ...result, transition: null };
    vignette.sync({ ...restore, isObscured: true });
    expect(vignette.isVisible).toBe(false);
    expect(element.style.getPropertyValue("--settle-delay")).toBe("");

    now += 300;
    vignette.sync(restore);
    expect(element.dataset.vignette).toBe("win");
    expect(element.style.getPropertyValue("--settle-delay")).toBe("1800ms");
  });

  it("clear()는 정산 예정 시각을 보존하고 reset()은 지운다", () => {
    let now = 0;
    const { vignette, element } = createVignette(() => now);
    const result = input(myTurn, win);
    vignette.sync(result);
    expect(element.style.getPropertyValue("--settle-delay")).toBe("2300ms");

    vignette.clear();
    expect(vignette.isVisible).toBe(false);
    expect(element.dataset.vignette).toBeUndefined();
    expect(element.style.getPropertyValue("--settle-delay")).toBe("");

    now = 500;
    vignette.sync({ ...result, transition: null });
    expect(element.dataset.vignette).toBe("win");
    expect(element.style.getPropertyValue("--settle-delay")).toBe("1800ms");

    vignette.reset();
    expect(vignette.isVisible).toBe(false);
    expect(element.style.getPropertyValue("--settle-delay")).toBe("");

    vignette.sync({ ...result, transition: null });
    expect(element.dataset.vignette).toBe("win");
    expect(element.style.getPropertyValue("--settle-delay")).toBe("");
  });

  it.each([
    { elapsedMs: 2299, state: "loss", delay: "1ms" },
    { elapsedMs: 2300, state: undefined, delay: "" },
    { elapsedMs: 2301, state: undefined, delay: "" },
  ])(
    "오버레이를 $elapsedMs ms에 닫으면 정산 전에만 패배 연출을 복원한다",
    ({ elapsedMs, state, delay }) => {
      let now = 0;
      const { vignette, element } = createVignette(() => now);
      const result = input(beforeLoss, loss);
      vignette.sync({ ...result, isObscured: true });
      expect(vignette.isVisible).toBe(false);

      now = elapsedMs;
      vignette.sync({ ...result, transition: null });
      expect(element.dataset.vignette).toBe(state);
      expect(element.style.getPropertyValue("--settle-delay")).toBe(delay);
    },
  );

  it.each([
    { change: "테이블을 비우면", view: null },
    { change: "새 핸드를 시작하면", view: waiting },
  ])("$change 이전 정산 시각을 지운다", ({ view }) => {
    const { vignette, element } = createVignette(() => 0);
    const result = input(myTurn, win);
    vignette.sync(result);
    vignette.sync({ ...result, view, transition: null });
    expect(element.dataset.vignette).toBeUndefined();

    vignette.sync({ ...result, transition: null });
    expect(element.style.getPropertyValue("--settle-delay")).toBe("");
  });

  it("모션 감소 설정에서는 올인·패배 연출을 생략하고 내 차례를 표시한다", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
    }));
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    const { vignette, element } = createVignette();
    vignette.sync(input(waiting, myTurn));
    expect(element.dataset.vignette).toBe("turn");

    vignette.sync(input(beforeLoss, loss));
    expect(element.dataset.vignette).toBeUndefined();
  });

  it.each(["animationend", "animationcancel"])(
    "신호를 중단하면 %s 이벤트가 와도 올인 표시를 유지한다",
    (eventType) => {
      const { vignette, element, controller } = createVignette();
      vignette.sync(input(waiting, myTurn));
      controller.abort();
      element.dispatchEvent(new Event(eventType));
      expect(element.dataset.vignette).toBe("all-in");
    },
  );
});
