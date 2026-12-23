import { describe, expect, it } from "vitest";

import { distributePotChips } from "./distribute-pot-chips.ts";

describe("distributePotChips", () => {
  it("splits an even pot among winners alone", () => {
    expect(distributePotChips(100, ["A", "C"], ["A", "B", "C"])).toEqual({ A: 50, C: 50 });
  });

  it("awards a single odd chip to the first winner left of the button", () => {
    expect(distributePotChips(101, ["A", "C"], ["B", "C", "A"])).toEqual({ A: 50, C: 51 });
  });

  it("awards one odd chip per winner clockwise, skipping other seats", () => {
    const shares = distributePotChips(101, ["A", "B", "D"], ["B", "C", "D", "E", "F", "A"]);

    expect(shares).toEqual({ A: 33, B: 34, D: 34 });
  });
});
