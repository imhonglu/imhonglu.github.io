// cspell:words holdem
import { describe, expect, it } from "vitest";

import { isHoldemSpeed } from "./is-holdem-speed.ts";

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
