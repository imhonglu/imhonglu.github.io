import type { SeatId, SidePot } from "../types/game.ts";

/** All chips committed by a seat during the hand, including blinds. */
export interface PotContribution {
  readonly seatId: SeatId;
  readonly totalBet: number;
  readonly hasFolded: boolean;
}

/** Main pot followed by side pots, with unmatched bets kept separate. */
export interface SidePotCalculation {
  readonly pots: readonly SidePot[];
  readonly uncalledRefunds: Readonly<Record<SeatId, number>>;
}

/** Splits committed chips by eligibility while keeping folded chips in play. */
export function calculateSidePots(contributions: readonly PotContribution[]): SidePotCalculation {
  const levels = new Set(contributions.map(({ totalBet }) => totalBet).filter((bet) => bet > 0));
  const liveSeats = contributions.filter(({ hasFolded }) => hasFolded === false);
  const pots: SidePot[] = [];
  let previousLevel = 0;

  for (const level of [...levels].sort((a, b) => a - b)) {
    const contributors = contributions.filter(({ totalBet }) => totalBet >= level);
    const amount = (level - previousLevel) * contributors.length;
    previousLevel = level;

    const eligible = liveSeats.filter(({ totalBet }) => totalBet >= level);
    const [soleSeat] = eligible;
    if (contributors.length === 1 && soleSeat) {
      return { pots, uncalledRefunds: { [soleSeat.seatId]: amount } };
    }

    const previousPot = pots.at(-1);
    // Eligibility can only shrink. A folded-only layer belongs to the last live pot.
    if (
      previousPot &&
      (eligible.length === 0 || eligible.length === previousPot.eligibleSeatIds.length)
    ) {
      pots[pots.length - 1] = { ...previousPot, amount: previousPot.amount + amount };
      continue;
    }

    const seats = eligible.length > 0 ? eligible : liveSeats;
    pots.push({ amount, eligibleSeatIds: seats.map(({ seatId }) => seatId) });
  }

  return { pots, uncalledRefunds: {} };
}
