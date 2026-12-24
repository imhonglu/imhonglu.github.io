import type { SeatState } from "../types/game.ts";

/** Returns whether the seat has chips and can join the next hand. */
export function isSeatActive(seat: SeatState) {
  return seat.isSittingOut === false && seat.stack > 0;
}
