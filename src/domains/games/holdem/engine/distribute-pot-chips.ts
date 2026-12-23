import type { SeatId } from "../types/game.ts";

/**
 * Splits a pot evenly and awards odd chips clockwise from the button's left.
 *
 * @param clockwiseOrderFromLeftOfButton - Table order including every winner.
 */
export function distributePotChips(
  amount: number,
  winners: readonly SeatId[],
  clockwiseOrderFromLeftOfButton: readonly SeatId[],
): Record<SeatId, number> {
  const orderedWinners = winners.toSorted(
    (a, b) => clockwiseOrderFromLeftOfButton.indexOf(a) - clockwiseOrderFromLeftOfButton.indexOf(b),
  );
  const share = Math.floor(amount / winners.length);
  const oddChips = amount % winners.length;

  return Object.fromEntries(
    orderedWinners.map((seatId, index) => [seatId, share + (index < oddChips ? 1 : 0)]),
  );
}
