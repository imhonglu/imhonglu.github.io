// cspell:words holdem preflop
import { describe, expect, it, onTestFinished, vi } from "vitest";

import type { SoloSeatCount } from "../constants/solo-seat-counts.ts";
import type { HoldemEvent } from "../types/observability.ts";
import type { SoloMatchSessionOptions, SoloSessionSnapshot } from "./solo-match-session.ts";
import { SoloMatchSession } from "./solo-match-session.ts";

const PLAYER_ID = "player";

/** 덱을 카드 등급 순으로 유지하고 고정된 시점을 기준으로 이벤트 발생 시각을 측정합니다. */
function startSession(options: SoloMatchSessionOptions = {}) {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  vi.setSystemTime(0);

  const events: HoldemEvent[] = [];
  const updates: SoloSessionSnapshot[] = [];
  const session = new SoloMatchSession({
    rng: () => 0.99,
    now: () => 100 + Date.now(),
    ...options,
    onEvent: (event) => {
      events.push(event);
      options.onEvent?.(event);
    },
    onUpdate: (snapshot) => {
      updates.push(snapshot);
      options.onUpdate?.(snapshot);
    },
  });
  onTestFinished(() => session.dispose());

  return { session, events, updates };
}

/** 재시작 시 호출자에게 전파된 오류를 원본과 비교할 수 있도록 반환합니다. */
function captureRestartError(session: SoloMatchSession, seatCount: SoloSeatCount) {
  try {
    session.newMatch(seatCount);
  } catch (error) {
    return error;
  }

  expect.fail("Expected newMatch to throw");
}

/** 보통 속도의 일대일 대전에서 봇이 먼저 행동하는 플롭까지 진행합니다. */
async function openFlop(session: SoloMatchSession) {
  expect(session.submitAction({ type: "call" })).toBe(true);
  await vi.advanceTimersByTimeAsync(949);
  expect(session.getSnapshot().view.street).toBe("preflop");
  await vi.advanceTimersByTimeAsync(1);
  expect(session.getSnapshot().view).toMatchObject({ street: "flop", actingSeatId: "bot-1" });
}

describe("SoloMatchSession", () => {
  it("starts heads-up and replaces pending turns when changing table size", async () => {
    const { session, events, updates } = startSession({ botDelayMs: 350 });
    expect(events).toEqual([
      { type: "match-started", timestamp: 100, scope: "solo", handNumber: 1, seatCount: 2 },
    ]);
    expect(updates).toEqual([session.getSnapshot()]);
    expect(updates[0]).toMatchObject({
      seatCount: 2,
      isPaused: false,
      view: { viewerSeatId: PLAYER_ID, actingSeatId: PLAYER_ID },
      legalActions: { callAmount: 10 },
    });

    expect(session.newMatch(4)).toBe(true);
    expect(session.getSnapshot().view.seats).toHaveLength(4);
    expect(session.newMatch(6)).toBe(true);
    expect(session.getSnapshot().view.seats).toHaveLength(6);
    expect(vi.getTimerCount()).toBe(1);
    expect(session.newMatch(2)).toBe(true);
    await vi.advanceTimersByTimeAsync(350);

    expect(events).toMatchObject([
      { type: "match-started", seatCount: 2 },
      { type: "match-started", seatCount: 4 },
      { type: "match-started", seatCount: 6 },
      { type: "match-started", seatCount: 2 },
    ]);
    expect(updates.map(({ seatCount }) => seatCount)).toEqual([2, 4, 6, 2]);
    expect(session.getSnapshot().view.log).toEqual([]);
  });

  it("fails construction before the first update when the match start observer throws", () => {
    const observerError = new Error("Match start observer failed");
    const onUpdate = vi.fn<() => void>();

    expect(() =>
      startSession({
        initialSeatCount: 4,
        onEvent: ({ type }) => {
          if (type === "match-started") {
            throw observerError;
          }
        },
        onUpdate,
      }),
    ).toThrow(observerError);
    expect(onUpdate).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("publishes the new table and schedules the bot before rethrowing a restart error", async () => {
    const observerError = new Error("Match start observer failed");
    let updatesAtStart = 0;
    const { session, events, updates } = startSession({
      botDelayMs: 350,
      onEvent: (event) => {
        if (event.type === "match-started" && event.seatCount === 4) {
          updatesAtStart = updates.length;
          throw observerError;
        }
      },
    });

    const failure = captureRestartError(session, 4);

    expect(failure).toBe(observerError);
    expect(updatesAtStart).toBe(1);
    expect(updates.map(({ seatCount }) => seatCount)).toEqual([2, 4]);
    expect(updates.at(-1)).toEqual(session.getSnapshot());
    expect(updates.at(-1)?.view.actingSeatId).toBe("bot-3");
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(350);

    expect(events.at(-1)).toMatchObject({ type: "bot-acted", seatId: "bot-3" });
    expect(updates.at(-1)?.view.actingSeatId).toBe(PLAYER_ID);
  });

  it("skips the update and bot turn when the restart observer disposes the session and throws", () => {
    const observerError = new Error("Observer failed after disposal");
    const { session, updates } = startSession({
      onEvent: (event) => {
        if (event.type === "match-started" && event.seatCount === 4) {
          session.dispose();
          throw observerError;
        }
      },
    });

    const failure = captureRestartError(session, 4);

    expect(failure).toBe(observerError);
    expect(updates.map(({ seatCount }) => seatCount)).toEqual([2]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("publishes the replacement match once when the restart observer starts it and throws", () => {
    const observerError = new Error("Observer failed after another restart");
    const { session, updates } = startSession({
      onEvent: (event) => {
        if (event.type === "match-started" && event.seatCount === 4) {
          session.newMatch(6);
          throw observerError;
        }
      },
    });

    const failure = captureRestartError(session, 4);

    expect(failure).toBe(observerError);
    expect(updates.map(({ seatCount }) => seatCount)).toEqual([2, 6]);
    expect(updates.at(-1)).toEqual(session.getSnapshot());
    expect(vi.getTimerCount()).toBe(1);
  });

  it("does not duplicate hand publication when the restart observer submits an action and throws", () => {
    const observerError = new Error("Observer failed after reentrant action");
    let hasRestarted = false;
    let hasSubmitted = false;
    const { session, events, updates } = startSession({
      botDelayMs: 350,
      onEvent: (event) => {
        if (event.type === "match-started" && hasRestarted) {
          hasSubmitted = session.submitAction({ type: "call" });
          throw observerError;
        }
      },
    });

    hasRestarted = true;
    const failure = captureRestartError(session, 2);

    expect(hasSubmitted).toBe(true);
    expect(failure).toBe(observerError);
    expect(events.filter(({ type }) => type === "action-applied")).toHaveLength(1);
    expect(updates).toHaveLength(2);
    expect(updates.at(-1)).toEqual(session.getSnapshot());
    expect(vi.getTimerCount()).toBe(1);
  });

  it("does not duplicate updates when the restart observer pauses the session and throws", () => {
    const observerError = new Error("Observer failed after pausing");
    const { session, updates } = startSession({
      botDelayMs: 350,
      onEvent: (event) => {
        if (event.type === "match-started" && event.seatCount === 4) {
          session.setPaused(true);
          throw observerError;
        }
      },
    });

    const failure = captureRestartError(session, 4);

    expect(failure).toBe(observerError);
    expect(updates.map(({ seatCount, isPaused }) => ({ seatCount, isPaused }))).toEqual([
      { seatCount: 2, isPaused: false },
      { seatCount: 4, isPaused: true },
    ]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("skips initial hand publication when the restart observer disposes without throwing", () => {
    const { session, updates } = startSession({
      onEvent: (event) => {
        if (event.type === "match-started" && event.seatCount === 4) {
          session.dispose();
        }
      },
    });

    expect(session.newMatch(4)).toBe(true);
    expect(updates.map(({ seatCount }) => seatCount)).toEqual([2]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rethrows the original update error when the restart observer succeeds", () => {
    const updateError = new Error("Update failed");
    const { session, events } = startSession({
      onUpdate: ({ seatCount }) => {
        if (seatCount === 4) {
          throw updateError;
        }
      },
    });

    const failure = captureRestartError(session, 4);

    expect(events.at(-1)).toMatchObject({ type: "match-started", seatCount: 4 });
    expect(failure).toBe(updateError);
  });

  it("preserves restart observer and update errors in order", () => {
    const observerError = new Error("Match start observer failed");
    const updateError = new Error("Update failed");
    const { session } = startSession({
      onEvent: (event) => {
        if (event.type === "match-started" && event.seatCount === 4) {
          throw observerError;
        }
      },
      onUpdate: ({ seatCount }) => {
        if (seatCount === 4) {
          throw updateError;
        }
      },
    });

    const failure = captureRestartError(session, 4);

    expect.assert(failure instanceof AggregateError);
    expect(failure.message).toBe("Failed to publish solo match start.");
    expect(failure.errors).toHaveLength(2);
    expect(failure.errors[0]).toBe(observerError);
    expect(failure.errors[1]).toBe(updateError);
  });

  it("publishes the turn and schedules the bot before notifying a failing observer", async () => {
    let publishedTurn: SoloSessionSnapshot | undefined;
    let pendingTimers = 0;
    const { session, events, updates } = startSession({
      botDelayMs: 350,
      onEvent: ({ type }) => {
        if (type === "action-applied") {
          publishedTurn = updates.at(-1);
          pendingTimers = vi.getTimerCount();
          throw new Error("Action observer failed");
        }
      },
    });

    expect(session.submitAction({ type: "call" })).toBe(true);
    expect(publishedTurn).toMatchObject({ view: { street: "preflop", actingSeatId: "bot-1" } });
    expect(pendingTimers).toBe(1);
    await vi.advanceTimersByTimeAsync(350);

    expect(events.at(-1)).toMatchObject({ type: "bot-acted", seatId: "bot-1" });
    expect(updates.at(-1)?.view).toMatchObject({ street: "flop", actingSeatId: "bot-1" });
    expect(vi.getTimerCount()).toBe(1);
  });

  it("continues through rejection, bot and settlement observer failures", async () => {
    const { session, events, updates } = startSession({
      botDelayMs: 350,
      onEvent: ({ type }) => {
        if (type === "action-rejected" || type === "bot-acted" || type === "hand-settled") {
          throw new Error(type);
        }
      },
    });

    expect(session.submitAction({ type: "check" })).toBe(false);
    expect(session.submitAction({ type: "all-in" })).toBe(true);
    await vi.advanceTimersByTimeAsync(350);

    expect(events.slice(1).map(({ type }) => type)).toEqual([
      "action-rejected",
      "action-applied",
      "bot-acted",
      "hand-settled",
    ]);
    expect(updates.at(-1)?.view.result?.reason).toBe("fold");
    expect(session.nextHand()).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("uses the fixed delay even for an all-in, settles the fold and deals again", async () => {
    const { session, events, updates } = startSession({ botDelayMs: 350 });
    expect(session.nextHand()).toBe(false);
    expect(session.submitAction({ type: "all-in" })).toBe(true);
    expect(updates.at(-1)?.view.actingSeatId).toBe("bot-1");

    await vi.advanceTimersByTimeAsync(349);
    expect(events).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);

    expect(events.slice(1)).toEqual([
      {
        type: "action-applied",
        timestamp: 100,
        scope: "solo",
        handNumber: 1,
        seatId: PLAYER_ID,
        actionType: "all-in",
      },
      {
        type: "bot-acted",
        timestamp: 450,
        scope: "solo",
        handNumber: 1,
        seatId: "bot-1",
        actionType: "fold",
      },
      {
        type: "hand-settled",
        timestamp: 450,
        scope: "solo",
        handNumber: 1,
        reason: "fold",
        potAwarded: 40,
        winners: [PLAYER_ID],
      },
    ]);
    expect(updates.at(-1)?.view).toMatchObject({
      result: { reason: "fold", potAwarded: 40 },
      seats: [
        { id: PLAYER_ID, stack: 1020 },
        { id: "bot-1", stack: 980 },
      ],
    });
    expect(session.submitAction({ type: "call" })).toBe(false);
    session.setPaused(true);
    expect(session.nextHand()).toBe(false);
    session.setPaused(false);
    expect(session.nextHand()).toBe(true);
    expect(updates.at(-1)?.view).toMatchObject({
      handNumber: 2,
      actingSeatId: "bot-1",
      result: null,
      log: [],
    });
    expect(vi.getTimerCount()).toBe(1);
  });

  it("uses normal pacing by default and adds a pause before the first flop action", async () => {
    const { session, updates } = startSession();
    expect(updates[0]?.speed).toBe("normal");
    await openFlop(session);

    // 이 난숫값에서는 봇이 빠르게 결정하는 데 693밀리초, 플롭을 확인하는 데 550밀리초가 더 걸립니다.
    await vi.advanceTimersByTimeAsync(1242);
    expect(session.getSnapshot().view.actingSeatId).toBe("bot-1");
    await vi.advanceTimersByTimeAsync(1);
    expect(session.getSnapshot().view.actingSeatId).toBe(PLAYER_ID);
  });

  it("keeps the 260 ms flop pause when switching to fast before the bot acts", async () => {
    const { session } = startSession();
    await openFlop(session);
    session.setSpeed("fast");

    // 이 난숫값에서는 빠른 속도로 설정한 봇이 결정하는 데 335밀리초, 플롭을 확인하는 데 260밀리초가 더 걸립니다.
    await vi.advanceTimersByTimeAsync(594);
    expect(session.getSnapshot().view.actingSeatId).toBe("bot-1");
    await vi.advanceTimersByTimeAsync(1);
    expect(session.getSnapshot().view.actingSeatId).toBe(PLAYER_ID);
  });

  it("keeps the 550 ms flop pause when resuming before the bot acts", async () => {
    const { session } = startSession();
    await openFlop(session);
    session.setPaused(true);
    session.setPaused(false);

    await vi.advanceTimersByTimeAsync(1242);
    expect(session.getSnapshot().view.actingSeatId).toBe("bot-1");
    await vi.advanceTimersByTimeAsync(1);
    expect(session.getSnapshot().view.actingSeatId).toBe(PLAYER_ID);
  });

  it("changes speed on the player's turn without republishing the table", () => {
    const { session, updates } = startSession();
    const initial = session.getSnapshot();
    session.setSpeed("fast");

    expect(session.getSnapshot()).toEqual({ ...initial, speed: "fast" });
    expect(updates).toEqual([initial]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("restarts only the pending bot turn without republishing the table", async () => {
    const { session, updates, events } = startSession({ initialSpeed: "slow" });
    expect(session.submitAction({ type: "all-in" })).toBe(true);
    await vi.advanceTimersByTimeAsync(100);
    session.setSpeed("fast");
    expect(session.getSnapshot().speed).toBe("fast");
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(625);
    session.setSpeed("fast");
    expect(updates.map(({ speed }) => speed)).toEqual(["slow", "slow"]);
    expect(session.getSnapshot().view.result).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(events.at(-1)).toMatchObject({ type: "hand-settled", reason: "fold" });
    expect(updates.at(-1)?.speed).toBe("fast");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("preserves state and engine reasons for illegal and out-of-turn decisions", () => {
    const { session, events, updates } = startSession();
    const initial = session.getSnapshot();
    expect(session.submitAction({ type: "check" })).toBe(false);
    expect(session.getSnapshot()).toEqual(initial);

    expect(session.submitAction({ type: "call" })).toBe(true);
    const pending = session.getSnapshot();
    expect(session.submitAction({ type: "check" })).toBe(false);
    expect(session.getSnapshot()).toEqual(pending);
    expect(updates).toEqual([initial, pending]);
    expect(vi.getTimerCount()).toBe(1);

    const rejection = {
      type: "action-rejected",
      scope: "solo",
      timestamp: 100,
      handNumber: 1,
      seatId: PLAYER_ID,
      code: "illegal-action",
    };
    expect(events.filter(({ type }) => type === "action-rejected")).toEqual([
      { ...rejection, reason: "Illegal action or target amount." },
      { ...rejection, reason: "Seat is out of turn." },
    ]);
  });

  it("cancels the timer on pause and resumes one bot at a time", async () => {
    const { session, events, updates } = startSession({
      initialSeatCount: 6,
      botDelayMs: 20,
    });
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(10);
    session.setPaused(true);
    session.setPaused(true);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(100);
    expect(events).toHaveLength(1);
    expect(updates.map(({ isPaused }) => isPaused)).toEqual([false, true]);

    session.setPaused(false);
    await vi.advanceTimersByTimeAsync(19);
    expect(events).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(events.at(-1)).toMatchObject({ type: "bot-acted", seatId: "bot-3" });
    expect(updates.at(-1)?.isPaused).toBe(false);
    await vi.advanceTimersByTimeAsync(20);
    expect(events.at(-1)).toMatchObject({ type: "bot-acted", seatId: "bot-4" });
  });

  it("keeps the first delay when the pause update immediately resumes play", async () => {
    const rng = vi.fn<() => number>(() => 0.99);
    const { session } = startSession({
      rng,
      onUpdate: ({ isPaused }) => {
        if (isPaused) {
          session.setPaused(false);
        }
      },
    });
    expect(session.submitAction({ type: "call" })).toBe(true);
    await vi.advanceTimersByTimeAsync(100);
    rng.mockClear();
    session.setPaused(true);

    expect(rng).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(949);
    expect(session.getSnapshot().view.street).toBe("preflop");
    await vi.advanceTimersByTimeAsync(1);
    expect(session.getSnapshot().view.street).toBe("flop");
  });

  it("uses a speed selected while paused only when the bot turn resumes", async () => {
    const { session, updates } = startSession();
    expect(session.submitAction({ type: "all-in" })).toBe(true);
    session.setPaused(true);
    session.setSpeed("fast");
    expect(session.getSnapshot()).toMatchObject({ speed: "fast", isPaused: true });
    expect(updates).toHaveLength(3);
    expect(vi.getTimerCount()).toBe(0);

    session.setPaused(false);
    expect(updates.at(-1)).toMatchObject({ speed: "fast", isPaused: false });
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(625);
    expect(session.getSnapshot().view.result).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(session.getSnapshot().view.result?.reason).toBe("fold");
  });

  it("keeps new matches paused and blocks player decisions until resumed", () => {
    const { session, events, updates } = startSession();
    session.setPaused(true);
    session.setSpeed("fast");
    expect(updates.at(-1)).toMatchObject({ speed: "normal", isPaused: true });
    expect(session.submitAction({ type: "fold" })).toBe(false);
    expect(events).toHaveLength(1);
    expect(session.newMatch(4)).toBe(true);
    expect(session.newMatch()).toBe(true);
    expect(session.getSnapshot()).toMatchObject({ seatCount: 4, speed: "fast", isPaused: true });
    expect(vi.getTimerCount()).toBe(0);
    session.setPaused(false);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("reports a forced showdown once and stops at a match winner", () => {
    // 보드의 마지막 카드와 클럽 에이스를 맞바꿔 두 플레이어가 같은 스트레이트 플러시를 완성하지 못하게 합니다.
    const rng = vi.fn<() => number>(() => 0.99).mockReturnValueOnce(8 / 52);
    const { session, events } = startSession({ config: { startingStack: 10 }, rng });
    expect(session.getSnapshot().view.matchWinnerId).toBe(PLAYER_ID);
    expect(session.nextHand()).toBe(false);
    session.setPaused(true);
    session.setPaused(false);
    expect(events).toMatchObject([
      { type: "match-started" },
      { type: "hand-settled", reason: "showdown", potAwarded: 20, winners: [PLAYER_ID] },
    ]);
  });

  it("closes once, cancels the pending turn and ignores later commands", async () => {
    const { session, events, updates } = startSession({ initialSeatCount: 4 });
    const initial = session.getSnapshot();
    session.dispose();
    session.dispose();
    expect(vi.getTimerCount()).toBe(0);
    session.setSpeed("fast");
    session.setPaused(true);
    expect(session.newMatch(2)).toBe(false);
    expect(session.nextHand()).toBe(false);
    expect(session.submitAction({ type: "call" })).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);

    expect(session.getSnapshot()).toEqual(initial);
    expect(updates).toEqual([initial]);
    expect(events.slice(1)).toEqual([{ type: "session-closed", scope: "solo", timestamp: 100 }]);
  });

  it("excludes private fields from every event through showdown and closure", async () => {
    const { session, events } = startSession({ botDelayMs: 350 });
    expect(session.submitAction({ type: "check" })).toBe(false);
    expect(session.submitAction({ type: "call" })).toBe(true);
    await vi.advanceTimersByTimeAsync(350);

    for (const street of ["flop", "turn", "river"]) {
      await vi.advanceTimersByTimeAsync(350);
      expect(session.getSnapshot().view.street).toBe(street);
      expect(session.submitAction({ type: "call" })).toBe(true);
    }

    expect(session.getSnapshot().view.result?.reason).toBe("showdown");
    expect(events.at(-1)).toMatchObject({ type: "hand-settled", reason: "showdown" });
    session.dispose();

    for (const event of events) {
      const json = JSON.stringify(event);
      expect(json).not.toContain('"deck"');
      expect(json).not.toContain('"holeCards"');
    }
  });
});
