import { describe, expect, it } from "vitest";

import { createSoundPlayer } from "../testing/create-sound-player.ts";
import type { PlayerAction } from "../types/game.ts";
import type { TableTransition } from "./describe-table-transition.ts";
import { playTableTransition } from "./play-table-transition.ts";

const unchanged: TableTransition = {
  isNewHand: false,
  isSameHand: true,
  revealedHoleCards: [],
  revealDurationMs: 0,
  dealtBoardCards: [],
  isAllInRunout: false,
  settlementDelayMs: 0,
  latestAction: null,
  hasPotChanged: false,
  changedStackSeatIds: [],
  isViewerTurnStart: false,
  isSettledNow: false,
  isViewerWinner: false,
  viewerOutcome: null,
  seatLastActions: new Map(),
};

describe("playTableTransition", () => {
  it("stays silent when the table has not changed", () => {
    const sound = createSoundPlayer();
    playTableTransition(sound, unchanged, 65);

    expect(sound.playShuffle).not.toHaveBeenCalled();
    expect(sound.playDeal).not.toHaveBeenCalled();
    expect(sound.playCheck).not.toHaveBeenCalled();
    expect(sound.playFold).not.toHaveBeenCalled();
    expect(sound.playChips).not.toHaveBeenCalled();
    expect(sound.playTurnCue).not.toHaveBeenCalled();
    expect(sound.playShowdown).not.toHaveBeenCalled();
  });

  it("shuffles and schedules two cards before the first turn cue", () => {
    const sound = createSoundPlayer();
    playTableTransition(
      sound,
      {
        ...unchanged,
        isNewHand: true,
        isSameHand: false,
        isViewerTurnStart: true,
      },
      83,
    );

    expect(sound.playShuffle).toHaveBeenCalledOnce();
    expect(sound.playShuffle).toHaveBeenCalledBefore(sound.playDeal);
    expect(sound.playDeal.mock.calls).toEqual([[2, 83, 120]]);
    expect(sound.playDeal).toHaveBeenCalledBefore(sound.playTurnCue);
    expect(sound.playTurnCue).toHaveBeenCalledOnce();
    expect(sound.playShowdown).not.toHaveBeenCalled();
  });

  it.each([
    [{ type: "check" }, "check"],
    [{ type: "fold" }, "fold"],
    [{ type: "call" }, "call"],
    [{ type: "bet", amount: 40 }, "bet"],
    [{ type: "raise", amount: 80 }, "bet"],
    [{ type: "all-in" }, "all-in"],
  ] satisfies [PlayerAction, string][])("plays only the action sound for %o", (action, cue) => {
    const sound = createSoundPlayer();
    playTableTransition(
      sound,
      {
        ...unchanged,
        latestAction: { street: "flop", actorId: "B", actorName: "Bob", action, chipsDelta: 0 },
      },
      65,
    );

    expect(sound.playShuffle).not.toHaveBeenCalled();
    expect(sound.playDeal).not.toHaveBeenCalled();
    expect(sound.playCheck).toHaveBeenCalledTimes(cue === "check" ? 1 : 0);
    expect(sound.playFold).toHaveBeenCalledTimes(cue === "fold" ? 1 : 0);
    expect(sound.playChips.mock.calls).toEqual(cue === "check" || cue === "fold" ? [] : [[cue]]);
    expect(sound.playTurnCue).not.toHaveBeenCalled();
    expect(sound.playShowdown).not.toHaveBeenCalled();
  });

  it("schedules each reveal and board card before settlement, which takes priority over a turn cue", () => {
    const sound = createSoundPlayer();
    playTableTransition(
      sound,
      {
        ...unchanged,
        latestAction: {
          street: "flop",
          actorId: "A",
          actorName: "Alice",
          action: { type: "call" },
          chipsDelta: 40,
        },
        revealedHoleCards: [
          { seatId: "B", cardDelaysMs: [0, 60] },
          { seatId: "C", cardDelaysMs: [170, 230] },
        ],
        dealtBoardCards: [
          { index: 3, delayMs: 500 },
          { index: 4, delayMs: 950 },
        ],
        isSettledNow: true,
        isViewerWinner: true,
        settlementDelayMs: 1200,
        isViewerTurnStart: true,
      },
      65,
    );

    expect(sound.playChips).toHaveBeenCalledBefore(sound.playDeal);
    expect(sound.playDeal.mock.calls).toEqual([
      [1, 0, 0],
      [1, 0, 60],
      [1, 0, 170],
      [1, 0, 230],
      [1, 0, 500],
      [1, 0, 950],
    ]);
    expect(sound.playDeal.mock.invocationCallOrder.at(-1)).toBeLessThan(
      sound.playShowdown.mock.invocationCallOrder[0],
    );
    expect(sound.playShowdown.mock.calls).toEqual([[true, 1200]]);
    expect(sound.playTurnCue).not.toHaveBeenCalled();
  });

  it("keeps simultaneous card cues and an immediate loss sound", () => {
    const sound = createSoundPlayer();
    playTableTransition(
      sound,
      {
        ...unchanged,
        dealtBoardCards: [
          { index: 3, delayMs: 0 },
          { index: 4, delayMs: 0 },
        ],
        isSettledNow: true,
      },
      65,
    );

    expect(sound.playDeal.mock.calls).toEqual([
      [1, 0, 0],
      [1, 0, 0],
    ]);
    expect(sound.playShowdown.mock.calls).toEqual([[false, 0]]);
  });
});
