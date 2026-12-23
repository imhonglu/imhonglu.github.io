import { describe, expect, it } from "vitest";

import type { PlayerAction } from "../types/game.ts";
import { parseClientToHostMessage } from "./parse-client-to-host-message.ts";
import { serializeP2pMessage } from "./serialize-p2p-message.ts";

describe("parseClientToHostMessage", () => {
  it("normalizes hello names and requires a string", () => {
    const raw = serializeP2pMessage({ type: "hello", name: " Alice   Smith " });
    expect(parseClientToHostMessage(raw)).toEqual({ type: "hello", name: "Alice Smith" });
    expect(parseClientToHostMessage({ type: "hello", name: " " })).toEqual({
      type: "hello",
      name: "Player",
    });
    expect(parseClientToHostMessage({ type: "hello", name: 42 })).toBeNull();
  });

  it("round trips every action with its hand number", () => {
    const actions: PlayerAction[] = [
      { type: "fold" },
      { type: "check" },
      { type: "call" },
      { type: "all-in" },
      { type: "bet", amount: 1 },
      { type: "raise", amount: 40 },
    ];
    for (const action of actions) {
      const raw = serializeP2pMessage({ type: "action", handNumber: 1, action });
      expect(parseClientToHostMessage(raw)).toEqual({ type: "action", handNumber: 1, action });
    }
  });

  it("requires positive integer hand numbers and bet or raise targets", () => {
    for (const value of [-1, 0, 1.5, NaN, Infinity, "1", null, undefined]) {
      expect(
        parseClientToHostMessage({ type: "action", handNumber: value, action: { type: "call" } }),
      ).toBeNull();
      for (const type of ["bet", "raise"]) {
        const action = { type, amount: value };
        expect(parseClientToHostMessage({ type: "action", handNumber: 1, action })).toBeNull();
      }
    }
  });

  it("rejects malformed and unknown actions", () => {
    for (const action of [null, [], "call", { type: "skip" }, { type: "bet" }]) {
      expect(parseClientToHostMessage({ type: "action", handNumber: 1, action })).toBeNull();
    }
  });

  it("reads each getter once and returns only the validated values", () => {
    let typeReads = 0;
    let handReads = 0;
    let actionReads = 0;
    let amountReads = 0;
    const raw = {
      get type() {
        return ++typeReads === 1 ? "action" : "hello";
      },
      get handNumber() {
        return ++handReads === 1 ? 1 : -1;
      },
      get action() {
        actionReads++;
        return {
          type: "raise",
          get amount() {
            return ++amountReads === 1 ? 40 : -1;
          },
        };
      },
    };

    expect(parseClientToHostMessage(raw)).toEqual({
      type: "action",
      handNumber: 1,
      action: { type: "raise", amount: 40 },
    });
    expect([typeReads, handReads, actionReads, amountReads]).toEqual([1, 1, 1, 1]);
  });
});
