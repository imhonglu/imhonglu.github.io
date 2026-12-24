import type { SeatState } from "../types/game.ts";

/** 해당 좌석의 플레이어에게 칩이 남아 있고 다음 핸드에 참여할 수 있는지 확인합니다. */
export function isSeatActive(seat: SeatState) {
  return seat.isSittingOut === false && seat.stack > 0;
}
