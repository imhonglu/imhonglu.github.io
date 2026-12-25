import { describe, expect, it } from "vitest";

import { parseClientToHostMessage } from "./parse-client-to-host-message.ts";
import { readAction } from "./read-action.ts";

describe("readAction", () => {
  it.for(["amount", "type"])(
    "일반 객체가 Object.prototype에서 상속한 %s를 읽지 않고 거부한다",
    (key) => {
      const action = key === "amount" ? { type: "raise" } : { amount: 10 };
      let reads = 0;
      let parsed: ReturnType<typeof parseClientToHostMessage> | undefined;

      expect(() => {
        Object.defineProperty(Object.prototype, key, {
          configurable: true,
          get() {
            reads++;
            return key === "amount" ? 10 : "raise";
          },
        });
        try {
          parsed = parseClientToHostMessage({
            type: "action",
            handNumber: 1,
            actionSeq: 0,
            action,
          });
          readAction(action);
        } finally {
          Reflect.deleteProperty(Object.prototype, key);
        }
      }).toThrow(RangeError);
      expect(parsed).toBeNull();
      expect(reads).toBe(0);
    },
  );

  it.for(["type", "amount"])("rejects inherited %s without reading it", (key) => {
    let reads = 0;
    const prototype = {
      get [key]() {
        reads++;
        return key === "type" ? "bet" : 10;
      },
    };
    const action = Object.setPrototypeOf(
      key === "type" ? { amount: 10 } : { type: "bet" },
      prototype,
    );

    expect(() => readAction(action)).toThrow(TypeError);
    expect(reads).toBe(0);
  });

  it("reads changing type and amount getters once", () => {
    let typeReads = 0;
    let amountReads = 0;
    const action = {
      get type() {
        return ++typeReads === 1 ? "bet" : "fold";
      },
      get amount() {
        return ++amountReads === 1 ? 10 : -1;
      },
    };

    expect(readAction(action)).toStrictEqual({ type: "bet", amount: 10 });
    expect([typeReads, amountReads]).toEqual([1, 1]);
  });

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
