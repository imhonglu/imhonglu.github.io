import type { SeatState } from "../types/game.ts";
import { isSeatActive } from "./is-seat-active.ts";

/** Identifies the last player with chips who has not left the table. */
export function matchWinner(seats: readonly SeatState[]) {
  const active = seats.filter(isSeatActive);
  return active.length === 1 ? (active[0]?.id ?? null) : null;
}
