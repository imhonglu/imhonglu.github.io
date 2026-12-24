import { describe, expect, it } from "vitest";

import type { ActionLogEntry, PlayerAction } from "../types/game.ts";
import { formatDecisionText } from "./format-decision-text.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";

const decisions = [
  [{ type: "fold" }, 0, "Fold", "폴드"],
  [{ type: "check" }, 0, "Check", "체크"],
  [{ type: "call" }, 30, "Call 30", "콜 30"],
  [{ type: "bet", amount: 80 }, 80, "Bet 80", "베팅 80"],
  [{ type: "raise", amount: 120 }, 40, "Raise 120", "레이즈 120"],
  [{ type: "all-in" }, 920, "All-in 920", "올인 920"],
] satisfies [PlayerAction, number, string, string][];

describe("formatDecisionText", () => {
  it.each(decisions)("formats %j in both locales", (action, chipsDelta, en, ko) => {
    const entry: ActionLogEntry = {
      actorId: "A",
      actorName: "Alice",
      action,
      chipsDelta,
      street: "flop",
    };

    expect(formatDecisionText(entry, getHoldemLabels("en"))).toBe(en);
    expect(formatDecisionText(entry, getHoldemLabels("ko"))).toBe(ko);
  });
});
