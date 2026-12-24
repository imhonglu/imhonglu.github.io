// cspell:words holdem
import { describe, expect, it } from "vitest";

import { HOLDEM_PACING_PROFILES } from "../constants/pacing.ts";
import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import { describeTableTransition } from "./describe-table-transition.ts";

const { slow, normal, fast } = HOLDEM_PACING_PROFILES;
const match = createMatch(
  [
    { id: "A", name: "Alice", kind: "human" },
    { id: "B", name: "Bob", kind: "human" },
  ],
  undefined,
  () => 0.5,
);
const opening = projectTableView(match, "B");
const called = projectTableView(applyAction(match, { type: "call" }), "B");
const folded = projectTableView(applyAction(match, { type: "fold" }), "B");
const showdown = projectTableView(
  applyAction(applyAction(match, { type: "all-in" }), { type: "call" }),
  "B",
);
const board = showdown.communityCards;
const flop = { ...called, communityCards: board.slice(0, 3) };
const turn = { ...called, communityCards: board.slice(0, 4) };
const river = { ...called, communityCards: board };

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
      potChanged: false,
      changedStackSeatIds: [],
      isViewerTurnStart: true,
      isSettledNow: false,
      isViewerWinner: false,
    });
  });

  it("resets on New Match before any action in hand one without comparing balances", () => {
    const restarted = {
      ...opening,
      pot: opening.pot + 2,
      seats: opening.seats.map((seat) => ({ ...seat, stack: seat.stack - 1 })),
    };

    expect(
      describeTableTransition(opening, restarted, normal, { forceNewHand: true }),
    ).toMatchObject({
      isNewHand: true,
      isSameHand: false,
      potChanged: false,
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
    expect(describeTableTransition(opening, showdown, normal, { forceNewHand: true })).toEqual(
      restored,
    );
    expect(describeTableTransition(showdown, showdown, normal, { forceNewHand: true })).toEqual(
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
    expect(describeTableTransition(turn, showdown, normal)).toMatchObject({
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
      settlementDelayMs: 1230,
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
    expect(describeTableTransition(flop, showdown, normal)).toMatchObject({
      isAllInRunout: true,
      revealedHoleCards: [{ seatId: "A", cardDelaysMs: [0, 70] }],
      revealDurationMs: 340,
      dealtBoardCards: [
        { index: 3, delayMs: 520 },
        { index: 4, delayMs: 1240 },
      ],
      settlementDelayMs: 1580,
    });
    expect(describeTableTransition(flop, showdown, fast).settlementDelayMs).toBe(870);
  });

  it("waits for both flips before settling a river showdown with no new board cards", () => {
    expect(describeTableTransition(river, showdown, normal)).toMatchObject({
      revealedHoleCards: [{ seatId: "A", cardDelaysMs: [0, 70] }],
      revealDurationMs: 340,
      dealtBoardCards: [],
      settlementDelayMs: 750,
    });
  });

  it.each([
    { profile: slow, first: [0, 90], second: [240, 330], settlementDelayMs: 1200 },
    { profile: normal, first: [0, 70], second: [180, 250], settlementDelayMs: 930 },
    { profile: fast, first: [0, 45], second: [110, 155], settlementDelayMs: 555 },
  ])("staggers live opponents in table order and settles at $settlementDelayMs ms", (timing) => {
    const fourSeats = createMatch(
      ["A", "B", "C", "D"].map((id) => ({ id, name: id, kind: "human" })),
      undefined,
      () => 0.5,
    );
    const afterFold = applyAction(fourSeats, { type: "fold" });
    const allIn = applyAction(afterFold, { type: "all-in" });
    const settled = applyAction(applyAction(allIn, { type: "call" }), { type: "call" });
    const current = projectTableView(settled, "B");
    const previous = {
      ...projectTableView(afterFold, "B"),
      communityCards: current.communityCards,
    };
    const reordered = { ...current, seats: current.seats.toReversed() };

    expect(describeTableTransition(previous, reordered, timing.profile)).toMatchObject({
      revealedHoleCards: [
        { seatId: "C", cardDelaysMs: timing.first },
        { seatId: "A", cardDelaysMs: timing.second },
      ],
      dealtBoardCards: [],
      settlementDelayMs: timing.settlementDelayMs,
    });
  });

  it("requires an existing hidden opponent and at least one newly visible card", () => {
    const missing = { ...river, seats: river.seats.filter(({ id }) => id !== "A") };
    const empty = {
      ...showdown,
      seats: showdown.seats.map((seat) => ({ ...seat, holeCards: [] })),
    };

    for (const [previous, current] of [
      [missing, showdown],
      [river, empty],
      [{ ...river, seats: showdown.seats }, showdown],
      [river, { ...showdown, result: folded.result }],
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
      potChanged: true,
      changedStackSeatIds: ["A"],
      isViewerTurnStart: true,
    });
    expect(describeTableTransition(reordered, called, normal)).toMatchObject({
      latestAction: null,
      potChanged: false,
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
      isViewerTurnStart: false,
      settlementDelayMs: 0,
      latestAction: { action: { type: "fold" } },
    });
    expect(
      describeTableTransition(folded, { ...folded, viewerSeatId: null }, normal),
    ).toMatchObject({
      isSettledNow: false,
      isViewerWinner: false,
    });
    expect(describeTableTransition(null, folded, normal).isSettledNow).toBe(true);
    expect(describeTableTransition(folded, { ...folded, handNumber: 2 }, normal).isSettledNow).toBe(
      true,
    );
  });
});
