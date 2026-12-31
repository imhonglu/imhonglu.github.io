// @vitest-environment happy-dom
// cspell:words allin
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { getLegalActions } from "../engine/get-legal-actions.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import type { PlayerAction, SeatTableView } from "../types/game.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";
import {
  HoldemActionDock,
  type HoldemActionDockOptions,
  type HoldemActionDockRenderInput,
} from "./holdem-action-dock.ts";

const labels = getHoldemLabels("en");
const korean = getHoldemLabels("ko");
const match = createMatch(
  [
    { id: "A", name: "Alice", kind: "human" },
    { id: "B", name: "Bob", kind: "human" },
  ],
  {},
  () => 0.5,
);
const opening = projectTableView(match, "A");
const legalActions = getLegalActions(match);
const finished = projectTableView(applyAction(match, { type: "fold" }), "A");
const matchOver = { ...finished, matchWinnerId: "B" };
const settlement = {
  summary: "Bob +30",
  delayMs: 420,
  isSameSettlement: false,
  hasSeatChanges: false,
};

/** 테이블에서 도크에 전달하는 현재 좌석과 정산 정보를 준비합니다. */
function input(view: SeatTableView): HoldemActionDockRenderInput {
  return {
    view,
    viewerSeat: view.seats.find(({ id }) => id === view.viewerSeatId),
    labels,
    legalActions,
    options: {},
    previousAtSamePosition: null,
    settlement: view.result ? settlement : null,
  };
}

/** 실제 컨트롤을 문서에 연결하고 테이블로 전달되는 입력과 단축키를 기록합니다. */
function mountDock() {
  const toolbar = {
    bindTurnShortcuts: vi.fn<HoldemActionDockOptions["toolbar"]["bindTurnShortcuts"]>(),
    bindNextShortcuts: vi.fn<HoldemActionDockOptions["toolbar"]["bindNextShortcuts"]>(),
  };
  const callbacks = {
    onAction: vi.fn<(action: PlayerAction) => void>(),
    onNextHand: vi.fn<() => void>(),
    onNewMatch: vi.fn<() => void>(),
    onRematch: vi.fn<() => void>(),
    onReturnToLobby: vi.fn<() => void>(),
  };
  const playClick = vi.fn<() => void>();
  const dock = new HoldemActionDock({ toolbar, callbacks, playClick });
  onTestFinished(() => dock.dispose());
  document.body.append(dock.element);
  onTestFinished(() => dock.element.remove());

  function button(name: string) {
    const control = dock.element.querySelector(`button[data-testid="holdem-${name}"]`);
    expect.assert(control instanceof HTMLButtonElement);
    return control;
  }

  function slider() {
    const control = dock.element.querySelector("input");
    expect.assert(control);
    return control;
  }

  return { dock, toolbar, callbacks, playClick, button, slider };
}

describe("HoldemActionDock", () => {
  it("내 차례와 상대 차례를 구분하고 정산과 관전 중에는 강조를 해제한다", () => {
    const { dock } = mountDock();
    const waiting = projectTableView(match, "B");
    const spectator = projectTableView(match, null);
    const { classList } = dock.element;

    dock.syncState(opening);
    expect(classList).toContain("holdem-action-dock--active");
    expect(classList).not.toContain("holdem-action-dock--waiting");

    dock.syncState(waiting);
    dock.render(input(waiting));
    expect(classList).not.toContain("holdem-action-dock--active");
    expect(classList).toContain("holdem-action-dock--waiting");
    expect(dock.element.textContent).toBe(`${labels.waitingForActor}: Alice`);

    dock.syncState(finished);
    expect(classList).not.toContain("holdem-action-dock--active");
    expect(classList).not.toContain("holdem-action-dock--waiting");

    dock.syncState(opening);
    dock.render(input(opening));
    dock.syncState(spectator);
    dock.render(input(spectator));
    expect(classList).not.toContain("holdem-action-dock--active");
    expect(classList).not.toContain("holdem-action-dock--waiting");
    expect(dock.element.querySelector(".holdem-controls")?.childElementCount).toBe(0);
  });

  it("같은 차례의 경고 갱신은 입력을 유지하고 허용 액션 변경은 이전 차례를 중단한다", () => {
    const { dock, toolbar, callbacks, button, slider } = mountDock();
    const initial = { ...input(opening), options: { isSoloControlsVisible: false } };
    dock.render(initial);
    const range = slider();
    const raise = button("action-bet");
    const signal = toolbar.bindTurnShortcuts.mock.calls[0][1];
    range.value = "240";
    range.dispatchEvent(new Event("input"));
    range.focus();

    const options = { ...initial.options, statusMessage: "Reconnecting" };
    const warning = {
      ...input(structuredClone(opening)),
      legalActions: { ...legalActions },
      options,
      previousAtSamePosition: { ...initial, locale: labels.locale },
    };
    dock.render(warning);
    expect(slider()).toBe(range);
    expect(range.value).toBe("240");
    expect(document.activeElement).toBe(range);
    expect(button("action-bet")).toBe(raise);
    expect(signal.aborted).toBe(false);

    dock.render({
      ...warning,
      previousAtSamePosition: { ...warning, locale: labels.locale },
      legalActions: { ...legalActions, canFold: false },
    });
    expect(signal.aborted).toBe(true);
    expect(slider()).not.toBe(range);
    expect(button("action-bet")).not.toBe(raise);
    expect(dock.element.querySelector(".holdem-action-fold")).toBeNull();
    raise.click();
    expect(callbacks.onAction).not.toHaveBeenCalled();
    button("action-call").click();
    expect(callbacks.onAction).toHaveBeenCalledWith({ type: "call" });
  });

  it("언어가 바뀌면 슬라이더 포커스와 금액, 번역된 레이즈 안내를 함께 복원한다", () => {
    const { dock, slider, button, callbacks } = mountDock();
    const initial = input(opening);
    dock.render(initial);
    const range = slider();
    range.value = "240";
    range.dispatchEvent(new Event("input"));
    range.focus();
    const snapshot = dock.captureLocaleSnapshot();
    expect(snapshot.focusKey).toBe("slider");

    dock.render({
      ...initial,
      labels: korean,
      previousAtSamePosition: { ...initial, locale: labels.locale },
    });
    dock.restoreLocaleSnapshot(snapshot);

    expect(slider()).not.toBe(range);
    expect(document.activeElement).toBe(slider());
    expect(slider().value).toBe("240");
    expect(button("action-bet").textContent).toBe(`${korean.raiseTo} 240`);
    button("action-bet").click();
    expect(callbacks.onAction).toHaveBeenCalledWith({ type: "raise", amount: 240 });
  });

  it.each([
    ["action-call", "action-call"],
    ["action-allin", "action-all-in"],
    ["quick-pot", "quick-pot"],
  ])("버튼 구성이 바뀌어도 테스트 ID 없이 %s의 포커스를 복원한다", (name, focusKey) => {
    const { dock, button, slider } = mountDock();
    dock.render(input(opening));
    slider().value = "320";
    const control = button(name);
    delete control.dataset.testid;
    control.focus();
    const snapshot = dock.captureLocaleSnapshot();
    expect(snapshot.focusKey).toBe(focusKey);

    dock.render({
      ...input(opening),
      labels: korean,
      legalActions: { ...legalActions, canFold: false },
    });
    dock.restoreLocaleSnapshot(snapshot);

    expect(document.activeElement).toBe(button(name));
    expect(slider().value).toBe("320");
  });

  it("테스트 ID가 같아도 레이즈에서 베팅으로 포커스를 옮기지 않는다", () => {
    const { dock, button } = mountDock();
    dock.render(input(opening));
    const raise = button("action-bet");
    raise.focus();
    const snapshot = dock.captureLocaleSnapshot();

    const flop = applyAction(applyAction(match, { type: "call" }), { type: "check" });
    dock.render({
      ...input(projectTableView(flop, "B")),
      labels: korean,
      legalActions: getLegalActions(flop),
    });
    dock.restoreLocaleSnapshot(snapshot);

    expect(document.activeElement).not.toBe(button("action-bet"));
    expect(raise.dataset.focusKey).toBe("action-raise");
    expect(button("action-bet").dataset.focusKey).toBe("action-bet");
  });

  it("기존 동작이 사라지면 같은 위치의 다른 버튼으로 포커스를 옮기지 않는다", () => {
    const { dock, button } = mountDock();
    dock.render(input(opening));
    button("action-fold").focus();
    const snapshot = dock.captureLocaleSnapshot();

    dock.render({
      ...input(opening),
      labels: korean,
      legalActions: { ...legalActions, canFold: false },
    });
    dock.restoreLocaleSnapshot(snapshot);

    expect(dock.element.contains(document.activeElement)).toBe(false);
  });

  it("핸드 정산 후 다음 핸드만 허용하고 게스트로 바뀌면 요약과 공개 지연을 유지한다", () => {
    const { dock, button, toolbar, callbacks } = mountDock();
    const initial = input(finished);
    dock.render(initial);
    const summary = dock.element.querySelector<HTMLElement>(".holdem-hand-summary");
    expect.assert(summary);
    expect(summary.textContent).toBe(settlement.summary);
    expect(summary.style.getPropertyValue("--settle-delay")).toBe("420ms");
    expect(dock.element.querySelectorAll("button")).toHaveLength(1);
    const next = button("next-hand");
    expect(toolbar.bindNextShortcuts.mock.calls[0][0]).toBe(next);
    next.click();
    expect(callbacks.onNextHand).toHaveBeenCalledOnce();

    const repeated = {
      ...initial,
      previousAtSamePosition: { ...initial, locale: labels.locale },
      settlement: { ...settlement, delayMs: 0, isSameSettlement: true },
    };
    dock.render(repeated);
    expect(dock.element.querySelector(".holdem-hand-summary")).toBe(summary);
    expect(button("next-hand")).toBe(next);

    dock.render({
      ...repeated,
      options: { isSoloControlsVisible: false, canAdvanceHand: false },
    });

    expect(dock.element.querySelector(".holdem-hand-summary")).toBe(summary);
    expect(summary.style.getPropertyValue("--settle-delay")).toBe("420ms");
    expect(dock.element.querySelector("button")).toBeNull();
    expect(dock.element.querySelector(".holdem-dock-status")?.textContent).toBe(
      labels.p2p.waitingForNextHand,
    );
    next.click();
    expect(callbacks.onNextHand).toHaveBeenCalledOnce();
  });

  it("탈락하면 다시 하기와 다음 핸드를 함께 표시하고 단축키는 다음 핸드에 연결한다", () => {
    const { dock, toolbar, callbacks, button } = mountDock();
    dock.render(
      input({
        ...finished,
        seats: finished.seats.map((seat) => (seat.id === "A" ? { ...seat, stack: 0 } : seat)),
      }),
    );

    expect(dock.element.textContent).toContain(labels.eliminatedNotice);
    expect(button("rematch").textContent).toBe(labels.playAgain);
    expect(toolbar.bindNextShortcuts.mock.calls[0][0]).toBe(button("next-hand"));
    button("rematch").click();
    expect(callbacks.onRematch).toHaveBeenCalledOnce();
    button("next-hand").click();
    expect(callbacks.onNextHand).toHaveBeenCalledOnce();
  });

  it("솔로 매치가 끝나면 다시 하기 버튼만 표시한다", () => {
    const { dock, button, toolbar } = mountDock();
    dock.render(input(matchOver));

    expect(dock.element.querySelectorAll("button")).toHaveLength(1);
    expect(button("rematch").textContent).toBe(labels.playAgain);
    expect(toolbar.bindNextShortcuts.mock.calls[0][0]).toBe(button("rematch"));
  });

  it("매치 종료 후 방장에게 재경기와 로비 복귀를 허용하고 게스트에게는 대기 안내를 표시한다", () => {
    const { dock, callbacks, playClick, button } = mountDock();
    const host = {
      ...input(matchOver),
      options: { isSoloControlsVisible: false, canRematch: true, canReturnToLobby: true },
    };
    dock.render(host);
    const summary = dock.element.querySelector(".holdem-match-summary");
    expect.assert(summary);
    expect(button("rematch").textContent).toBe(labels.rematch);
    expect(button("match-lobby").textContent).toBe(labels.p2p.returnToLobby);
    button("rematch").click();
    button("match-lobby").click();
    expect(callbacks.onRematch).toHaveBeenCalledOnce();
    expect(callbacks.onReturnToLobby).toHaveBeenCalledOnce();
    expect(playClick).toHaveBeenCalledTimes(2);

    dock.render({
      ...host,
      previousAtSamePosition: { ...host, locale: labels.locale },
      options: { isSoloControlsVisible: false, canRematch: false },
      settlement: { ...settlement, isSameSettlement: true },
    });

    expect(dock.element.querySelector(".holdem-match-summary")).toBe(summary);
    expect(dock.element.querySelector("button")).toBeNull();
    expect(dock.element.querySelector(".holdem-dock-status")?.textContent).toBe(
      labels.p2p.waitingForRematch,
    );
  });

  it("같은 매치 정산에서 좌석이 바뀌면 새 로비 복귀 버튼에 포커스를 복원한다", () => {
    const { dock, button } = mountDock();
    const host = {
      ...input(matchOver),
      options: { isSoloControlsVisible: false, canRematch: true, canReturnToLobby: true },
    };
    dock.render(host);
    const lobby = button("match-lobby");
    lobby.focus();

    dock.render({
      ...host,
      previousAtSamePosition: { ...host, locale: labels.locale },
      settlement: { ...settlement, isSameSettlement: true, hasSeatChanges: true },
    });

    expect(button("match-lobby")).not.toBe(lobby);
    expect(document.activeElement).toBe(button("match-lobby"));
    expect(button("match-lobby").dataset.focusKey).toBe("match-lobby");
  });

  it("도크를 정리한 뒤에는 기존 버튼과 단축키가 동작하지 않는다", () => {
    const { dock, callbacks, toolbar, button, playClick } = mountDock();
    dock.render(input(finished));
    const next = button("next-hand");
    const signal = toolbar.bindNextShortcuts.mock.calls[0][1];

    dock.dispose();
    next.click();

    expect(signal.aborted).toBe(true);
    expect(callbacks.onNextHand).not.toHaveBeenCalled();
    expect(playClick).not.toHaveBeenCalled();
  });
});
