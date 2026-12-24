import type { SeatState } from "../types/game.ts";

/** 해당 좌석의 플레이어가 이번 핸드에서 여전히 베팅 결정을 내릴 수 있는지 확인합니다. */
export function canSeatAct(seat: SeatState) {
  return seat.hasFolded === false && seat.isAllIn === false && seat.isSittingOut === false;
}
