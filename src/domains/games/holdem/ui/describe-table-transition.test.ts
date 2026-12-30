// cspell:words holdem
import { assert, describe, expect, it } from "vitest";

import { HOLDEM_PACING_PROFILES, HOLDEM_SPEEDS } from "../constants/pacing.ts";
import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import type { GameState } from "../types/game.ts";
import { describeTableTransition, getSeatLastActions } from "./describe-table-transition.ts";

const { slow, normal, fast } = HOLDEM_PACING_PROFILES;
const match = createMatch(
  [
    { id: "A", name: "Alice", kind: "human" },
    { id: "B", name: "Bob", kind: "human" },
  ],
  undefined,
  () => 0.5,
);
const calledState = applyAction(match, { type: "call" });
const opening = projectTableView(match, "B");
const called = projectTableView(calledState, "B");
const folded = projectTableView(applyAction(match, { type: "fold" }), "B");
const showdown = projectTableView(
  applyAction(applyAction(match, { type: "all-in" }), { type: "call" }),
  "B",
);
const flopState = applyAction(calledState, { type: "check" });
const turnState = checkAround(flopState);
const riverState = checkAround(turnState);
const flop = projectTableView(flopState, "B");
const turn = projectTableView(turnState, "B");
const river = projectTableView(riverState, "B");
const riverShowdown = projectTableView(checkAround(riverState), "B");

/** 모든 좌석이 한 번씩 체크한 뒤의 게임 상태를 반환합니다. */
function checkAround(state: GameState) {
  for (let index = 0; index < state.seats.length; index++) {
    state = applyAction(state, { type: "check" });
  }

  return state;
}

/** 3인 핸드에서 리버의 마지막 체크 전후 상태를 반환합니다. */
function playThreePlayerShowdown() {
  const initial = createMatch(
    ["A", "B", "C"].map((id) => ({ id, name: id, kind: "human" })),
    undefined,
    () => 0.5,
  );
  const calls = applyAction(applyAction(initial, { type: "call" }), { type: "call" });
  const flop = applyAction(calls, { type: "check" });
  const river = checkAround(checkAround(flop));
  const previous = applyAction(applyAction(river, { type: "check" }), { type: "check" });
  const current = applyAction(previous, { type: "check" });

  return { previous, current };
}

describe("getSeatLastActions", () => {
  it("returns only current street actions until settlement", () => {
    const checked = projectTableView(applyAction(flopState, { type: "check" }), "B");

    expect(getSeatLastActions(checked)).toEqual(new Map([["B", checked.log.at(-1)]]));
    expect(getSeatLastActions(folded)).toEqual(new Map());
  });

  it("returns undefined for prototype names when neither seat has acted", () => {
    const initial = createMatch(
      ["toString", "constructor"].map((id) => ({ id, name: id, kind: "human" })),
      undefined,
      () => 0.5,
    );
    const actions = getSeatLastActions(projectTableView(initial, "toString"));

    expect(actions.get("toString")).toBeUndefined();
    expect(actions.get("constructor")).toBeUndefined();
  });
});

describe("describeTableTransition", () => {
  it("starts without replaying earlier bets or highlighting initial balances", () => {
    expect(describeTableTransition(null, called, normal)).toEqual({
      isNewHand: true,
      isSameHand: false,
      revealedHoleCards: [],
      revealDurationMs: 0,
      dealtBoardCards: [],
      isAllInRunout: false,
      settlementDelayMs: 0,
      latestAction: null,
      seatLastActions: new Map([["A", called.log[0]]]),
      hasPotChanged: false,
      changedStackSeatIds: [],
      isViewerTurnStart: true,
      isSettledNow: false,
      isViewerWinner: false,
      viewerOutcome: null,
    });
  });

  it("keeps each seat's latest action on the same street across repeated views", () => {
    const raised = applyAction(calledState, { type: "raise", amount: 40 });
    const before = projectTableView(raised, "B");
    const after = projectTableView(applyAction(raised, { type: "raise", amount: 60 }), "B");
    const actions = new Map([
      ["A", after.log[2]],
      ["B", after.log[1]],
    ]);

    expect(describeTableTransition(before, after, normal).seatLastActions).toEqual(actions);
    expect(describeTableTransition(after, after, normal).seatLastActions).toEqual(actions);
  });

  it("clears earlier actions on a new street and starts with its first check", () => {
    const checked = projectTableView(applyAction(flopState, { type: "check" }), "B");

    expect(describeTableTransition(called, flop, normal).seatLastActions).toEqual(new Map());
    expect(describeTableTransition(flop, checked, normal).seatLastActions).toEqual(
      new Map([["B", checked.log.at(-1)]]),
    );
  });

  it("clears seat actions on settlement even when a fold ends the betting street", () => {
    expect(describeTableTransition(opening, folded, normal).seatLastActions).toEqual(new Map());
    expect(describeTableTransition(opening, showdown, normal).seatLastActions).toEqual(new Map());
  });

  it("distinguishes a match win, elimination and a loss with chips left", () => {
    const winner = showdown.matchWinnerId;
    const loser = showdown.seats.find((seat) => seat.stack === 0);
    assert.isNotNull(winner);
    assert.isDefined(loser);

    const winningView = { ...showdown, viewerSeatId: winner };
    const eliminatedView = { ...showdown, viewerSeatId: loser.id };
    const losingView = { ...riverShowdown, viewerSeatId: loser.id };

    expect(describeTableTransition(opening, winningView, normal)).toMatchObject({
      viewerOutcome: "match-won",
      isViewerWinner: true,
    });
    expect(describeTableTransition(opening, eliminatedView, normal).viewerOutcome).toBe(
      "eliminated",
    );
    expect(describeTableTransition(river, losingView, normal).viewerOutcome).toBe("lost");
  });

  it("reports a fold for the player who folded even on a restored view", () => {
    const player = { ...folded, viewerSeatId: "A" };

    expect(describeTableTransition(null, player, normal).viewerOutcome).toBe("folded");
  });

  it("treats missing seats and seats without cards as spectators before checking folds", () => {
    const missing = { ...folded, viewerSeatId: "C" };
    const withoutCards = {
      ...folded,
      viewerSeatId: "A",
      seats: folded.seats.map((seat) => ({ ...seat, holeCardCount: 0 })),
    };

    expect(describeTableTransition(null, missing, normal).viewerOutcome).toBe("spectating");
    expect(describeTableTransition(null, withoutCards, normal).viewerOutcome).toBe("spectating");
  });

  it("distinguishes a new elimination from a seat already sitting out", () => {
    const loser = showdown.seats.find((seat) => seat.stack === 0);
    assert.isDefined(loser);
    const before = { ...opening, viewerSeatId: loser.id };
    const sittingOut = { ...loser, isSittingOut: true };
    const after = { ...showdown, viewerSeatId: loser.id, seats: [sittingOut] };
    const absent = { ...before, seats: [sittingOut] };
    const restored = { ...after, seats: [{ ...sittingOut, totalBet: 0 }] };

    expect(describeTableTransition(before, after, normal).viewerOutcome).toBe("eliminated");
    expect(describeTableTransition(absent, after, normal).viewerOutcome).toBe("spectating");
    expect(describeTableTransition(null, restored, normal).viewerOutcome).toBe("spectating");
  });

  it("resets on New Match before any action in hand one without comparing balances", () => {
    const restarted = {
      ...opening,
      pot: opening.pot + 2,
      seats: opening.seats.map((seat) => ({ ...seat, stack: seat.stack - 1 })),
    };

    expect(
      describeTableTransition(opening, restarted, normal, { isNewHandForced: false }),
    ).toMatchObject({
      isNewHand: false,
      isSameHand: true,
      hasPotChanged: true,
    });
    expect(
      describeTableTransition(opening, restarted, normal, { isNewHandForced: true }),
    ).toMatchObject({
      isNewHand: true,
      isSameHand: false,
      hasPotChanged: false,
      changedStackSeatIds: [],
    });
  });

  it("keeps the original board timing without flipping restored or forced showdowns", () => {
    const restored = describeTableTransition(null, showdown, normal);

    expect(restored).toMatchObject({
      revealedHoleCards: [],
      revealDurationMs: 0,
      dealtBoardCards: [
        { index: 0, delayMs: 0 },
        { index: 1, delayMs: 110 },
        { index: 2, delayMs: 220 },
        { index: 3, delayMs: 720 },
        { index: 4, delayMs: 1440 },
      ],
      settlementDelayMs: 1780,
    });
    expect(describeTableTransition(opening, showdown, normal, { isNewHandForced: true })).toEqual(
      restored,
    );
    expect(describeTableTransition(showdown, showdown, normal, { isNewHandForced: true })).toEqual(
      restored,
    );
  });

  it("staggers the flop but reveals a lone turn or river immediately", () => {
    expect(describeTableTransition(called, flop, normal)).toMatchObject({
      revealedHoleCards: [],
      revealDurationMs: 0,
      dealtBoardCards: [
        { index: 0, delayMs: 0 },
        { index: 1, delayMs: 110 },
        { index: 2, delayMs: 220 },
      ],
      isAllInRunout: false,
      settlementDelayMs: 0,
    });
    expect(describeTableTransition(flop, turn, normal).dealtBoardCards).toEqual([
      { index: 3, delayMs: 0 },
    ]);
    expect(describeTableTransition(turn, river, normal).dealtBoardCards).toEqual([
      { index: 4, delayMs: 0 },
    ]);
  });

  it("flips the opponent's cards before dealing a lone river at showdown", () => {
    const allIn = applyAction(turnState, { type: "all-in" });
    const settled = projectTableView(applyAction(allIn, { type: "call" }), "B");

    expect(describeTableTransition(turn, settled, normal)).toMatchObject({
      revealedHoleCards: [{ seatId: "A", cardDelaysMs: [0, 70] }],
      revealDurationMs: 340,
      dealtBoardCards: [{ index: 4, delayMs: 520 }],
      isAllInRunout: false,
      settlementDelayMs: 860,
    });
  });

  it.each([
    {
      speed: "slow",
      profile: slow,
      cardDelaysMs: [0, 90],
      revealDurationMs: 420,
      boardDelaysMs: [655, 800, 945, 1655, 2655],
      settlementDelayMs: 3105,
    },
    {
      speed: "normal",
      profile: normal,
      cardDelaysMs: [0, 70],
      revealDurationMs: 340,
      boardDelaysMs: [520, 630, 740, 1240, 1960],
      settlementDelayMs: 2300,
    },
    {
      speed: "fast",
      profile: fast,
      cardDelaysMs: [0, 45],
      revealDurationMs: 220,
      boardDelaysMs: [330, 395, 460, 690, 1050],
      settlementDelayMs: 1330,
    },
  ])("flips before a full runout and settles after the river at $speed speed", (timing) => {
    expect(describeTableTransition(opening, showdown, timing.profile)).toMatchObject({
      isSameHand: true,
      isAllInRunout: true,
      revealedHoleCards: [{ seatId: "A", cardDelaysMs: timing.cardDelaysMs }],
      revealDurationMs: timing.revealDurationMs,
      dealtBoardCards: timing.boardDelaysMs.map((delayMs, index) => ({ index, delayMs })),
      latestAction: { actorId: "B", action: { type: "call" } },
      isSettledNow: true,
      settlementDelayMs: timing.settlementDelayMs,
    });
  });

  it.each(HOLDEM_SPEEDS)("settles after the last board card lands at %s speed", (speed) => {
    const transition = describeTableTransition(opening, showdown, HOLDEM_PACING_PROFILES[speed]);
    const lastBoardCard = transition.dealtBoardCards.at(-1);

    assert.isDefined(lastBoardCard);
    expect(transition.settlementDelayMs).toBeGreaterThanOrEqual(lastBoardCard.delayMs + 260);
  });

  it("shows the full board and settles immediately with reduced motion", () => {
    const transition = describeTableTransition(opening, showdown, normal, {
      isReducedMotion: true,
    });

    expect(transition).toMatchObject({
      isAllInRunout: true,
      revealedHoleCards: [],
      revealDurationMs: 0,
      dealtBoardCards: [
        { index: 0, delayMs: 0 },
        { index: 1, delayMs: 0 },
        { index: 2, delayMs: 0 },
        { index: 3, delayMs: 0 },
        { index: 4, delayMs: 0 },
      ],
      isSettledNow: true,
      settlementDelayMs: 0,
      changedStackSeatIds: ["A", "B"],
    });
  });

  it("does not replay flips or settlement on a repeated showdown", () => {
    expect(describeTableTransition(showdown, showdown, normal)).toMatchObject({
      revealedHoleCards: [],
      revealDurationMs: 0,
      dealtBoardCards: [],
      isSettledNow: false,
      settlementDelayMs: 0,
      latestAction: null,
    });
  });

  it("starts a two-street runout at the turn when the flop is already visible", () => {
    const allIn = applyAction(flopState, { type: "all-in" });
    const settled = projectTableView(applyAction(allIn, { type: "call" }), "B");

    expect(describeTableTransition(flop, settled, normal)).toMatchObject({
      isAllInRunout: true,
      revealedHoleCards: [{ seatId: "A", cardDelaysMs: [0, 70] }],
      revealDurationMs: 340,
      dealtBoardCards: [
        { index: 3, delayMs: 520 },
        { index: 4, delayMs: 1240 },
      ],
      settlementDelayMs: 1580,
    });
    expect(describeTableTransition(flop, settled, fast)).toMatchObject({
      dealtBoardCards: [
        { index: 3, delayMs: 330 },
        { index: 4, delayMs: 690 },
      ],
      settlementDelayMs: 970,
    });
  });

  it("waits for both flips before settling a river showdown with no new board cards", () => {
    expect(describeTableTransition(river, riverShowdown, normal)).toMatchObject({
      revealedHoleCards: [{ seatId: "A", cardDelaysMs: [0, 70] }],
      revealDurationMs: 340,
      dealtBoardCards: [],
      settlementDelayMs: 750,
    });
  });

  it.each([
    { profile: slow, first: [0, 90], second: [240, 330], settlementDelayMs: 1200 },
    { profile: normal, first: [0, 70], second: [180, 250], settlementDelayMs: 930 },
    { profile: fast, first: [0, 45], second: [110, 155], settlementDelayMs: 655 },
  ])("staggers live opponents in table order and settles at $settlementDelayMs ms", (timing) => {
    const { previous, current } = playThreePlayerShowdown();
    const before = projectTableView(previous, "B");
    const after = projectTableView(current, "B");

    expect(before.street).toBe("river");
    expect(describeTableTransition(before, after, timing.profile)).toMatchObject({
      revealedHoleCards: [
        { seatId: "A", cardDelaysMs: timing.first },
        { seatId: "C", cardDelaysMs: timing.second },
      ],
      dealtBoardCards: [],
      isSettledNow: true,
      settlementDelayMs: timing.settlementDelayMs,
    });
  });

  it("reveals all three hands to a spectator at a river showdown", () => {
    const { previous, current } = playThreePlayerShowdown();
    const before = projectTableView(previous, null);
    const after = projectTableView(current, null);

    expect(describeTableTransition(before, after, normal)).toMatchObject({
      revealedHoleCards: [
        { seatId: "A", cardDelaysMs: [0, 70] },
        { seatId: "B", cardDelaysMs: [180, 250] },
        { seatId: "C", cardDelaysMs: [360, 430] },
      ],
      dealtBoardCards: [],
      isViewerWinner: false,
      isSettledNow: true,
      settlementDelayMs: 1110,
    });
  });

  it("requires an existing hidden opponent and at least one newly visible card", () => {
    const missing = { ...river, seats: river.seats.filter(({ id }) => id !== "A") };
    const empty = {
      ...riverShowdown,
      seats: riverShowdown.seats.map((seat) => ({ ...seat, holeCards: [] })),
    };

    for (const [previous, current] of [
      [missing, riverShowdown],
      [river, empty],
      [{ ...river, seats: riverShowdown.seats }, riverShowdown],
      [river, { ...riverShowdown, result: folded.result }],
    ]) {
      expect(describeTableTransition(previous, current, normal)).toMatchObject({
        revealedHoleCards: [],
        revealDurationMs: 0,
        settlementDelayMs: 0,
      });
    }
  });

  it("uses the selected profile for a flop and turn without settlement", () => {
    expect(describeTableTransition(opening, turn, fast)).toMatchObject({
      isAllInRunout: true,
      dealtBoardCards: [
        { index: 0, delayMs: 0 },
        { index: 1, delayMs: 65 },
        { index: 2, delayMs: 130 },
        { index: 3, delayMs: 360 },
      ],
      settlementDelayMs: 0,
    });
  });

  it("detects a new action, pot, stack by seat ID and viewer turn only once", () => {
    const reordered = { ...called, seats: called.seats.toReversed() };

    expect(describeTableTransition(opening, reordered, normal)).toMatchObject({
      isSameHand: true,
      latestAction: { actorId: "A", action: { type: "call" }, chipsDelta: 10 },
      hasPotChanged: true,
      changedStackSeatIds: ["A"],
      isViewerTurnStart: true,
    });
    expect(describeTableTransition(reordered, called, normal)).toMatchObject({
      latestAction: null,
      hasPotChanged: false,
      changedStackSeatIds: [],
      isViewerTurnStart: false,
    });
    expect(
      describeTableTransition(null, { ...called, viewerSeatId: null }, normal).isViewerTurnStart,
    ).toBe(false);
  });

  it("resets for another viewer, a new hand, or a shorter board or log", () => {
    for (const [previous, current] of [
      [opening, { ...showdown, viewerSeatId: "A" }],
      [opening, { ...showdown, handNumber: 2 }],
      [river, flop],
      [called, opening],
    ]) {
      expect(describeTableTransition(previous, current, normal)).toMatchObject({
        isNewHand: true,
        isSameHand: false,
        revealedHoleCards: [],
        revealDurationMs: 0,
        isAllInRunout: false,
        latestAction: null,
      });
    }

    expect(describeTableTransition(river, flop, normal).dealtBoardCards).toHaveLength(3);
  });

  it("settles a fold immediately and distinguishes the winner from spectators", () => {
    expect(describeTableTransition(opening, folded, normal)).toMatchObject({
      revealedHoleCards: [],
      revealDurationMs: 0,
      isSettledNow: true,
      isViewerWinner: true,
      viewerOutcome: "won",
      isViewerTurnStart: false,
      settlementDelayMs: 0,
      latestAction: { action: { type: "fold" } },
    });
    expect(
      describeTableTransition(folded, { ...folded, viewerSeatId: null }, normal),
    ).toMatchObject({
      isSettledNow: false,
      isViewerWinner: false,
      viewerOutcome: "spectating",
    });
    expect(describeTableTransition(null, folded, normal).isSettledNow).toBe(true);
    expect(describeTableTransition(folded, { ...folded, handNumber: 2 }, normal).isSettledNow).toBe(
      true,
    );
  });
});
