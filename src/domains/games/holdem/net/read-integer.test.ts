import { describe, expect, it } from "vitest";

import { readInteger } from "./read-integer.ts";

describe("readInteger", () => {
  it("accepts both nonnegative safe integer limits by default", () => {
    expect(readInteger(0)).toBe(0);
    expect(readInteger(Number.MAX_SAFE_INTEGER)).toBe(Number.MAX_SAFE_INTEGER);
  });

  it("includes both bounds and rejects adjacent integers", () => {
    expect(readInteger(-2, -2, 6)).toBe(-2);
    expect(readInteger(6, -2, 6)).toBe(6);
    expect(() => readInteger(-3, -2, 6)).toThrow(RangeError);
    expect(() => readInteger(7, -2, 6)).toThrow(RangeError);
  });

  it("enforces the safe lower limit even with an unbounded minimum", () => {
    expect(readInteger(Number.MIN_SAFE_INTEGER, -Infinity)).toBe(Number.MIN_SAFE_INTEGER);
    expect(() => readInteger(Number.MIN_SAFE_INTEGER - 1, -Infinity)).toThrow(RangeError);
  });

  it.for([null, undefined, [], {}, "1", true, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    "rejects %s with default bounds",
    (value) => {
      expect(() => readInteger(value)).toThrow(RangeError);
    },
  );
});
