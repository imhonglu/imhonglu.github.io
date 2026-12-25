import { describe, expect, it } from "vitest";

import { evaluateBestHand } from "../engine/evaluate-best-hand.ts";
import type { HandResult } from "../types/game.ts";
import { describeHandResult } from "./describe-hand-result.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";

const en = getHoldemLabels("en");
const ko = getHoldemLabels("ko");
const seats = [
  { id: "A", name: "Alice" },
  { id: "B", name: "Bob" },
];
const hand = evaluateBestHand([
  { rank: 14, suit: "hearts" },
  { rank: 14, suit: "clubs" },
  { rank: 13, suit: "spades" },
  { rank: 8, suit: "clubs" },
  { rank: 3, suit: "spades" },
]);
const showdown: HandResult = {
  reason: "showdown",
  potAwarded: 121,
  payouts: { B: 121 },
  potBreakdown: [{ potIndex: 0, amount: 121, winners: ["B"], shares: { B: 121 } }],
  winners: ["B"],
  showdowns: [{ seatId: "B", hand }],
};

describe("describeHandResult", () => {
  it("returns no settlement while the hand is in progress", () => {
    expect(describeHandResult({ seats, result: null, matchWinnerId: null }, en)).toBeNull();
  });

  it("shows the match ending only in the status and the payout only in the summary", () => {
    expect(describeHandResult({ seats, result: showdown, matchWinnerId: "B" }, en)).toEqual({
      status: "Match over / Winner - Bob (One Pair)",
      summary: "Bob (One Pair) +121",
    });
  });

  it("lists split shares in seat order including the odd chip", () => {
    const result: HandResult = {
      ...showdown,
      winners: ["B", "A"],
      payouts: { A: 61, B: 60 },
      potBreakdown: [{ potIndex: 0, amount: 121, winners: ["B", "A"], shares: { A: 61, B: 60 } }],
      showdowns: [
        { seatId: "B", hand },
        { seatId: "A", hand },
      ],
    };

    expect(describeHandResult({ seats, result, matchWinnerId: null }, ko)).toEqual({
      status: "스플릿 팟 - Alice (원 페어), Bob (원 페어)",
      summary: "Alice (원 페어) +61, Bob (원 페어) +60",
    });
  });

  it("distinguishes separate pot winners from a split pot", () => {
    const result: HandResult = {
      ...showdown,
      winners: ["A", "B"],
      payouts: { A: 81, B: 40 },
      potBreakdown: [
        { potIndex: 0, amount: 81, winners: ["A"], shares: { A: 81 } },
        { potIndex: 1, amount: 40, winners: ["B"], shares: { B: 40 } },
      ],
    };

    expect(describeHandResult({ seats, result, matchWinnerId: null }, en)).toEqual({
      status: "Winner - Alice, Bob (One Pair)",
      summary: "Alice +81, Bob (One Pair) +40",
    });
  });

  it("describes an uncontested win in both languages without revealing a hand", () => {
    const result: HandResult = { ...showdown, reason: "fold", showdowns: [] };
    const view = { seats, result, matchWinnerId: null };

    expect(describeHandResult(view, en)).toEqual({
      status: "Winner - Bob",
      summary: "Bob - Won uncontested (+121)",
    });
    expect(describeHandResult(view, ko)).toEqual({
      status: "승리 - Bob",
      summary: "Bob - 상대 폴드 승 (+121)",
    });
  });
});
