import { describe, expect, it } from "vitest";

import { disposeAll } from "./dispose-all.ts";

describe("disposeAll", () => {
  it("runs cleanups in reverse order without changing the input", () => {
    const calls: number[] = [];
    const cleanups = Object.freeze([() => calls.push(1), () => calls.push(2), () => calls.push(3)]);

    expect(disposeAll(cleanups)).toEqual([]);
    expect(calls).toEqual([3, 2, 1]);
  });

  it("continues after failures and appends errors in execution order", () => {
    const setupError = new Error("setup");
    const firstError = new Error("first failure");
    const secondError = new Error("second failure");
    const errors = [setupError];
    let isFinished = false;

    const result = disposeAll(
      [
        () => {
          isFinished = true;
        },
        () => {
          throw secondError;
        },
        () => {
          throw firstError;
        },
      ],
      errors,
    );

    expect(isFinished).toBe(true);
    expect(result).toBe(errors);
    expect(errors).toEqual([setupError, firstError, secondError]);
  });
});
