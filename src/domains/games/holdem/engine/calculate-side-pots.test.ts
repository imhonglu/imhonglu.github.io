import { describe, expect, it } from "vitest";

import { calculateSidePots } from "./calculate-side-pots.ts";

describe("calculateSidePots", () => {
  it("puts equal heads-up bets in one pot", () => {
    const result = calculateSidePots([
      { seatId: "A", totalBet: 100, hasFolded: false },
      { seatId: "B", totalBet: 100, hasFolded: false },
    ]);

    expect(result).toEqual({
      pots: [{ amount: 200, eligibleSeatIds: ["A", "B"] }],
      uncalledRefunds: {},
    });
  });

  it("refunds only the unmatched part of a heads-up bet", () => {
    const result = calculateSidePots([
      { seatId: "A", totalBet: 250, hasFolded: false },
      { seatId: "B", totalBet: 100, hasFolded: false },
    ]);

    expect(result).toEqual({
      pots: [{ amount: 200, eligibleSeatIds: ["A", "B"] }],
      uncalledRefunds: { A: 150 },
    });
  });

  it("separates three all-ins without changing seat order", () => {
    const result = calculateSidePots([
      { seatId: "C", totalBet: 500, hasFolded: false },
      { seatId: "A", totalBet: 100, hasFolded: false },
      { seatId: "B", totalBet: 300, hasFolded: false },
    ]);

    expect(result).toEqual({
      pots: [
        { amount: 300, eligibleSeatIds: ["C", "A", "B"] },
        { amount: 400, eligibleSeatIds: ["C", "B"] },
      ],
      uncalledRefunds: { C: 200 },
    });
  });

  it("merges the folded seat's dead money into the four-seat main pot", () => {
    const result = calculateSidePots([
      { seatId: "A", totalBet: 100, hasFolded: false },
      { seatId: "B", totalBet: 300, hasFolded: false },
      { seatId: "C", totalBet: 500, hasFolded: false },
      { seatId: "D", totalBet: 50, hasFolded: true },
    ]);

    expect(result).toEqual({
      pots: [
        { amount: 350, eligibleSeatIds: ["A", "B", "C"] },
        { amount: 400, eligibleSeatIds: ["B", "C"] },
      ],
      uncalledRefunds: { C: 200 },
    });
  });

  it("merges adjacent layers of a side pot at a full table", () => {
    const result = calculateSidePots([
      { seatId: "A", totalBet: 50, hasFolded: false },
      { seatId: "B", totalBet: 100, hasFolded: false },
      { seatId: "C", totalBet: 150, hasFolded: false },
      { seatId: "D", totalBet: 200, hasFolded: false },
      { seatId: "E", totalBet: 200, hasFolded: false },
      { seatId: "F", totalBet: 125, hasFolded: true },
    ]);

    expect(result).toEqual({
      pots: [
        { amount: 300, eligibleSeatIds: ["A", "B", "C", "D", "E"] },
        { amount: 250, eligibleSeatIds: ["B", "C", "D", "E"] },
        { amount: 175, eligibleSeatIds: ["C", "D", "E"] },
        { amount: 100, eligibleSeatIds: ["D", "E"] },
      ],
      uncalledRefunds: {},
    });
  });

  it("keeps the folded seat's excess chips in the last contested side pot", () => {
    const result = calculateSidePots([
      { seatId: "A", totalBet: 100, hasFolded: false },
      { seatId: "B", totalBet: 300, hasFolded: false },
      { seatId: "C", totalBet: 300, hasFolded: false },
      { seatId: "D", totalBet: 500, hasFolded: true },
    ]);

    expect(result).toEqual({
      pots: [
        { amount: 400, eligibleSeatIds: ["A", "B", "C"] },
        { amount: 800, eligibleSeatIds: ["B", "C"] },
      ],
      uncalledRefunds: {},
    });
  });

  it("awards dead money to the remaining seat when no live bet exists", () => {
    const result = calculateSidePots([
      { seatId: "A", totalBet: 0, hasFolded: false },
      { seatId: "B", totalBet: 50, hasFolded: true },
    ]);

    expect(result).toEqual({
      pots: [{ amount: 50, eligibleSeatIds: ["A"] }],
      uncalledRefunds: {},
    });
  });
});
