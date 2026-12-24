import type { SeatState } from "../types/game.ts";

/** Returns whether the seat can still make betting decisions in this hand. */
export function canSeatAct(seat: SeatState) {
  return seat.hasFolded === false && seat.isAllIn === false && seat.isSittingOut === false;
}
