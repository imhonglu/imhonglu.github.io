import { describe, expect, it } from "vitest";

import { readAction } from "./read-action.ts";

describe("readAction", () => {
  it.for(["fold", "check", "call", "all-in"])("copies only the type for %s", (type) => {
    const action = {
      type,
      extra: true,
      get amount() {
        throw new Error("Unexpected amount access");
      },
    };

    expect(readAction(action)).toStrictEqual({ type });
  });

  it.for(["bet", "raise"])("accepts positive safe integer bounds for %s", (type) => {
    for (const amount of [1, Number.MAX_SAFE_INTEGER]) {
      expect(readAction({ type, amount, extra: true })).toStrictEqual({ type, amount });
    }
  });

  it.for([undefined, "1", -1, 0, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    "rejects an amount of %s for bets and raises",
    (amount) => {
      expect(() => readAction({ type: "bet", amount })).toThrow(RangeError);
      expect(() => readAction({ type: "raise", amount })).toThrow(RangeError);
    },
  );

  it("rejects unknown actions", () => {
    expect(() => readAction({ type: "pass" })).toThrow(RangeError);
  });
});
