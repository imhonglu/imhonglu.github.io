import type { SeatState } from "../types/game.ts";

/**
 * 지정한 위치의 왼쪽 좌석부터 시계 방향으로 모든 좌석을 한 번씩 나열합니다.
 *
 * @param index - 순회의 기준 위치입니다. `-1`을 지정하면 첫 번째 좌석부터 시작합니다.
 */
export function clockwiseSeats(seats: readonly SeatState[], index: number) {
  return [...seats.slice(index + 1), ...seats.slice(0, index + 1)];
}
