import type { GameState, SeatId } from "../types/game.ts";
import { matchWinner } from "./match-winner.ts";
import { recordAction } from "./record-action.ts";

/**
 * Sits a departing player out of future hands and immediately folds any live hand.
 *
 * @returns The original state if the seat is unknown.
 */
export function forfeitSeat(state: GameState, seatId: SeatId): GameState {
  const departing = state.seats.find((seat) => seat.id === seatId);
  if (departing === undefined) {
    return state;
  }

  const actor = { ...departing, isSittingOut: true };
  const seats = state.seats.map((seat) => (seat === departing ? actor : seat));
  if (state.result || state.actingSeatId === null) {
    return { ...state, seats, matchWinnerId: matchWinner(seats) };
  }

  if (actor.hasFolded) {
    return { ...state, seats };
  }

  return recordAction({ ...state, seats }, actor, { type: "fold" }, 0);
}
