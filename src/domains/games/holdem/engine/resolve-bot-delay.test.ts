// cspell:words holdem
import { describe, expect, it, vi } from "vitest";

import { DEFAULT_MATCH_CONFIG } from "../constants/holdem.ts";
import type { SeatState } from "../types/game.ts";
import { isHoldemSpeed, resolveBotDelay } from "./resolve-bot-delay.ts";
import type { ResolveBotDelayInput } from "./resolve-bot-delay.ts";

/** A routine call with a neutral draw so the preset times are directly observable. */
const decision: ResolveBotDelayInput = {
  state: { pot: 200, currentBet: 20, config: DEFAULT_MATCH_CONFIG, seats: [] },
  legalActions: { callAmount: 20 },
  speed: "normal",
  rng: () => 0.5,
};

describe("resolveBotDelay", () => {
  it.each([
    { pot: 200, currentBet: 0, callAmount: 0, delay: 620 },
    { pot: 200, currentBet: 20, callAmount: 0, delay: 850 },
    { pot: 150, currentBet: 79, callAmount: 79, delay: 850 },
    { pot: 150, currentBet: 80, callAmount: 80, delay: 1180 },
    { pot: 200, currentBet: 89, callAmount: 89, delay: 850 },
    { pot: 200, currentBet: 90, callAmount: 90, delay: 1180 },
  ])(
    "waits $delay ms for a $callAmount call against $currentBet in a $pot pot",
    ({ pot, currentBet, callAmount, delay }) => {
      expect(
        resolveBotDelay({
          ...decision,
          state: { ...decision.state, pot, currentBet },
          legalActions: { callAmount },
        }),
      ).toBe(delay);
    },
  );

  it("extends a small call only for a live all-in and never extends a free check", () => {
    const opponent: SeatState = {
      id: "opponent",
      name: "Opponent",
      kind: "human",
      stack: 0,
      holeCards: [],
      streetBet: 20,
      totalBet: 100,
      hasFolded: false,
      isAllIn: true,
      hasActed: true,
      isSittingOut: false,
    };
    const state = { ...decision.state, seats: [opponent] };
    expect(resolveBotDelay({ ...decision, state })).toBe(1180);
    expect(resolveBotDelay({ ...decision, state, legalActions: { callAmount: 0 } })).toBe(850);
    const folded = { ...state, seats: [{ ...opponent, hasFolded: true }] };
    expect(resolveBotDelay({ ...decision, state: folded })).toBe(850);
  });

  it("decreases decision time from slow through normal to fast", () => {
    const normal = resolveBotDelay(decision);
    expect(resolveBotDelay({ ...decision, speed: "slow" })).toBeGreaterThan(normal);
    expect(resolveBotDelay({ ...decision, speed: "fast" })).toBeLessThan(normal);
  });

  it("clamps the draw and adds the street pause after rounding the decision", () => {
    expect(resolveBotDelay({ ...decision, rng: () => -1 })).toBe(748);
    expect(resolveBotDelay({ ...decision, rng: () => 2 })).toBe(952);
    expect(resolveBotDelay({ ...decision, rng: () => 0.99, isNewStreet: true })).toBe(1500);
  });

  it.each([0, 350])("returns an explicit %i ms without drawing randomness", (explicitDelayMs) => {
    const rng = vi.fn<() => number>(() => 1);
    expect(resolveBotDelay({ ...decision, explicitDelayMs, rng, isNewStreet: true })).toBe(
      explicitDelayMs,
    );
    expect(rng).not.toHaveBeenCalled();
  });
});

describe("isHoldemSpeed", () => {
  it("accepts only exact preset names", () => {
    for (const value of ["slow", "normal", "fast"]) {
      expect(isHoldemSpeed(value)).toBe(true);
    }
    for (const value of ["", "FAST", "slow ", "turbo", null, undefined, 1, ["normal"], {}]) {
      expect(isHoldemSpeed(value)).toBe(false);
    }
  });
});
