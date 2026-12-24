import type { SeatState } from "../types/game.ts";

/**
 * Lists every seat once in clockwise order, starting left of the given position.
 *
 * @param index - Position to start after, or `-1` to start with the first seat.
 */
export function clockwiseSeats(seats: readonly SeatState[], index: number) {
  return [...seats.slice(index + 1), ...seats.slice(0, index + 1)];
}
