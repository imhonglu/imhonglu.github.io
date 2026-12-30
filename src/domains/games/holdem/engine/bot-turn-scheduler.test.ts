import { describe, expect, it, onTestFinished, vi } from "vitest";

import type { PlayerAction } from "../types/game.ts";
import { applyAction } from "./apply-action.ts";
import { BotTurnScheduler } from "./bot-turn-scheduler.ts";
import type { BotTurnScheduleInput } from "./bot-turn-scheduler.ts";
import { createMatch } from "./create-match.ts";

/** 봇이 먼저 행동할 플롭을 열고 대기 시간의 무작위 변동을 없앱니다. */
function prepareTurn() {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });

  const match = createMatch(
    [
      { id: "player", name: "Player", kind: "human" },
      { id: "bot", name: "Bot", kind: "bot" },
    ],
    {},
    () => 0.99,
  );
  const state = applyAction(applyAction(match, { type: "call" }), { type: "check" });
  const scheduler = new BotTurnScheduler();
  const input = {
    state,
    seatId: "bot",
    speed: "normal",
    isNewStreet: true,
    rng: vi.fn<() => number>(() => 0.5),
    onDecision: vi.fn<(action: PlayerAction) => void>(),
  } satisfies BotTurnScheduleInput;

  return { scheduler, input };
}

/** 실패한 예약이 남지 않고 같은 스케줄러가 다음 행동을 한 번만 전달하는지 확인합니다. */
async function expectRecovery(scheduler: BotTurnScheduler, input: BotTurnScheduleInput) {
  expect(scheduler.isPending).toBe(false);
  expect(vi.getTimerCount()).toBe(0);

  const onDecision = vi.fn<(action: PlayerAction) => void>();
  scheduler.schedule({ ...input, onDecision });
  expect(scheduler.isPending).toBe(true);
  await vi.advanceTimersByTimeAsync(1170);
  expect(onDecision).toHaveBeenCalledTimes(1);
  expect(scheduler.isPending).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
}

describe("BotTurnScheduler", () => {
  it("clears the pending turn before delivering one legal action", async () => {
    const { scheduler, input } = prepareTurn();
    const onDecision = vi.fn<
      (action: PlayerAction) => { isPending: boolean; actorId: string | undefined }
    >((action) => ({
      isPending: scheduler.isPending,
      actorId: applyAction(input.state, action, input.seatId).log.at(-1)?.actorId,
    }));
    expect(scheduler.isPending).toBe(false);
    scheduler.schedule({ ...input, onDecision });
    expect(scheduler.isPending).toBe(true);

    await vi.advanceTimersByTimeAsync(1170);
    expect(onDecision).toHaveBeenCalledTimes(1);
    expect(onDecision).toHaveReturnedWith({ isPending: false, actorId: "bot" });
    expect(scheduler.isPending).toBe(false);
  });

  it("cancels a pending turn without choosing an action", async () => {
    const { scheduler, input } = prepareTurn();
    scheduler.schedule({ ...input, explicitDelayMs: 50 });
    scheduler.cancel();
    expect(scheduler.isPending).toBe(false);

    await vi.advanceTimersByTimeAsync(50);
    expect(input.rng).not.toHaveBeenCalled();
    expect(input.onDecision).not.toHaveBeenCalled();
  });

  it("replaces the pending turn and waits the full delay for the latest decision", async () => {
    const { scheduler, input } = prepareTurn();
    const onDecision = vi.fn<(action: PlayerAction) => void>();
    scheduler.schedule({ ...input, explicitDelayMs: 50 });
    await vi.advanceTimersByTimeAsync(20);
    scheduler.schedule({ ...input, explicitDelayMs: 50, onDecision });

    await vi.advanceTimersByTimeAsync(49);
    expect(input.onDecision).not.toHaveBeenCalled();
    expect(onDecision).not.toHaveBeenCalled();
    expect(scheduler.isPending).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(onDecision).toHaveBeenCalledTimes(1);
    expect(scheduler.isPending).toBe(false);
  });

  it("propagates a synchronous rng error while replacing a turn and allows another turn", async () => {
    const { scheduler, input } = prepareTurn();
    scheduler.schedule({ ...input, explicitDelayMs: 50 });
    const failure = new Error("Delay calculation failed");
    input.rng.mockImplementationOnce(() => {
      throw failure;
    });

    let caught: unknown;
    try {
      scheduler.schedule(input);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBe(failure);
    expect(input.onDecision).not.toHaveBeenCalled();
    await expectRecovery(scheduler, input);
  });

  it("propagates an rng error during action selection and allows another turn", async () => {
    const { scheduler, input } = prepareTurn();
    const failure = new Error("Action selection failed");
    input.rng.mockImplementationOnce(() => {
      throw failure;
    });

    scheduler.schedule({ ...input, explicitDelayMs: 50 });
    await expect(vi.advanceTimersByTimeAsync(50)).rejects.toBe(failure);
    expect(input.onDecision).not.toHaveBeenCalled();
    await expectRecovery(scheduler, input);
  });

  it("propagates an onDecision error from the timer and allows another turn", async () => {
    const { scheduler, input } = prepareTurn();
    const failure = new Error("Decision delivery failed");
    input.onDecision.mockImplementationOnce(() => {
      throw failure;
    });

    scheduler.schedule({ ...input, explicitDelayMs: 50 });
    await expect(vi.advanceTimersByTimeAsync(50)).rejects.toBe(failure);
    expect(input.onDecision).toHaveBeenCalledTimes(1);
    await expectRecovery(scheduler, input);
  });

  describe.each([
    { phase: "delay calculation", explicitDelayMs: undefined },
    { phase: "action selection", explicitDelayMs: 50 },
  ])("when rng reenters during $phase", ({ explicitDelayMs }) => {
    it("leaves no timer or decision after cancellation", async () => {
      const { scheduler, input } = prepareTurn();
      input.rng.mockImplementationOnce(() => {
        scheduler.cancel();
        return 0.5;
      });

      scheduler.schedule({ ...input, explicitDelayMs });
      await vi.advanceTimersByTimeAsync(explicitDelayMs ?? 0);
      expect(scheduler.isPending).toBe(false);
      expect(vi.getTimerCount()).toBe(0);

      await vi.advanceTimersByTimeAsync(1170);
      expect(input.onDecision).not.toHaveBeenCalled();
    });

    it("preserves the replacement turn when rng throws after scheduling it", async () => {
      const { scheduler, input } = prepareTurn();
      const onDecision = vi.fn<(action: PlayerAction) => void>();
      const failure = new Error("Failed after replacement");
      input.rng.mockImplementationOnce(() => {
        scheduler.schedule({ ...input, explicitDelayMs: 50, onDecision });
        throw failure;
      });

      let caught: unknown;
      try {
        scheduler.schedule({ ...input, explicitDelayMs });
        await vi.advanceTimersByTimeAsync(explicitDelayMs ?? 0);
      } catch (error) {
        caught = error;
      }
      expect(caught).toBe(failure);
      expect(scheduler.isPending).toBe(true);
      expect(vi.getTimerCount()).toBe(1);
      expect(onDecision).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(50);
      expect(input.onDecision).not.toHaveBeenCalled();
      expect(onDecision).toHaveBeenCalledTimes(1);
      expect(scheduler.isPending).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("delivers only the replacement decision once", async () => {
      const { scheduler, input } = prepareTurn();
      const onDecision = vi.fn<(action: PlayerAction) => void>();
      input.rng.mockImplementationOnce(() => {
        scheduler.schedule({ ...input, explicitDelayMs: 50, onDecision });
        return 0.5;
      });

      scheduler.schedule({ ...input, explicitDelayMs });
      await vi.advanceTimersByTimeAsync(explicitDelayMs ?? 0);
      expect(scheduler.isPending).toBe(true);
      expect(vi.getTimerCount()).toBe(1);

      await vi.advanceTimersByTimeAsync(50);
      expect(onDecision).toHaveBeenCalledTimes(1);
      expect(scheduler.isPending).toBe(false);

      scheduler.cancel();
      await vi.advanceTimersByTimeAsync(1170);
      expect(input.onDecision).not.toHaveBeenCalled();
      expect(onDecision).toHaveBeenCalledTimes(1);
    });
  });

  it.each([
    { isNewStreet: false, explicitDelayMs: undefined, delayMs: 300 },
    { isNewStreet: true, explicitDelayMs: undefined, delayMs: 560 },
    { isNewStreet: true, explicitDelayMs: 25, delayMs: 25 },
  ])("waits $delayMs ms at fast speed", async ({ isNewStreet, explicitDelayMs, delayMs }) => {
    const { scheduler, input } = prepareTurn();
    scheduler.schedule({ ...input, speed: "fast", isNewStreet, explicitDelayMs });

    await vi.advanceTimersByTimeAsync(delayMs - 1);
    expect(input.onDecision).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(input.onDecision).toHaveBeenCalledTimes(1);
  });
});
