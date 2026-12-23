// cspell:words holdem
import { describe, expect, it } from "vitest";

import { HOLDEM_PACING_PROFILES } from "../constants/pacing.ts";
import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import { describeTableTransition } from "./describe-table-transition.ts";

const { normal, fast } = HOLDEM_PACING_PROFILES;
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

  it("treats a forced hand as the first view even when the result was already visible", () => {
    expect(describeTableTransition(showdown, showdown, normal, { forceNewHand: true })).toEqual(
      describeTableTransition(null, showdown, normal),
    );
  });

  it("staggers the flop but reveals a lone turn or river immediately", () => {
    expect(describeTableTransition(called, flop, normal)).toMatchObject({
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
    expect(describeTableTransition(turn, showdown, normal)).toMatchObject({
      isAllInRunout: false,
      settlementDelayMs: 340,
    });
  });

  it("spaces a full runout by street and settles after the last card", () => {
    expect(describeTableTransition(opening, showdown, normal)).toMatchObject({
      isSameHand: true,
      isAllInRunout: true,
      dealtBoardCards: [
        { index: 0, delayMs: 0 },
        { index: 1, delayMs: 110 },
        { index: 2, delayMs: 220 },
        { index: 3, delayMs: 720 },
        { index: 4, delayMs: 1440 },
      ],
      latestAction: { actorId: "B", action: { type: "call" } },
      isSettledNow: true,
      settlementDelayMs: 1780,
    });
    expect(describeTableTransition(showdown, showdown, normal)).toMatchObject({
      dealtBoardCards: [],
      isSettledNow: false,
      settlementDelayMs: 0,
      latestAction: null,
    });
  });

  it("starts a two-street runout at the turn when the flop is already visible", () => {
    expect(describeTableTransition(flop, showdown, normal)).toMatchObject({
      isAllInRunout: true,
      dealtBoardCards: [
        { index: 3, delayMs: 0 },
        { index: 4, delayMs: 720 },
      ],
      settlementDelayMs: 1060,
    });
    expect(describeTableTransition(flop, showdown, fast).settlementDelayMs).toBe(540);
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
        isAllInRunout: false,
        latestAction: null,
      });
    }
    expect(describeTableTransition(river, flop, normal).dealtBoardCards).toHaveLength(3);
  });

  it("settles a fold immediately and distinguishes the winner from spectators", () => {
    expect(describeTableTransition(opening, folded, normal)).toMatchObject({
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
