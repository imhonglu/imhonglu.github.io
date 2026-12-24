import type { GameState, SeatId } from "../types/game.ts";
import { matchWinner } from "./match-winner.ts";
import { recordAction } from "./record-action.ts";

/**
 * 떠나는 플레이어를 이후 핸드에서 제외하고, 현재 핸드에 참여 중이면 즉시 폴드 처리합니다.
 *
 * @returns 해당 좌석을 찾을 수 없으면 원래 상태를 반환합니다.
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
