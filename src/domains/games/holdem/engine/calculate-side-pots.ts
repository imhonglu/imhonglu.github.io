import type { SeatId, SidePot } from "../types/game.ts";

/** 한 좌석이 이번 핸드에 낸 칩을 블라인드까지 포함해 나타냅니다. */
export interface PotContribution {
  readonly seatId: SeatId;
  readonly totalBet: number;
  readonly hasFolded: boolean;
}

/** 메인 팟과 사이드 팟을 차례로 나열하고 아무도 콜하지 않은 초과분은 따로 기록합니다. */
export interface SidePotCalculation {
  readonly pots: readonly SidePot[];
  readonly uncalledRefunds: Readonly<Record<SeatId, number>>;
}

/** 팟을 받을 자격에 따라 칩을 여러 팟으로 나누며 폴드한 플레이어가 낸 칩도 포함합니다. */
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
    // 베팅액 기준이 높아져도 팟을 받을 수 있는 플레이어는 늘지 않습니다.
    // 폴드한 플레이어만 칩을 낸 구간의 금액은 직전 팟에 합칩니다.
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
