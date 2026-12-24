import type { SeatState } from "../types/game.ts";
import { isSeatActive } from "./is-seat-active.ts";

/** 테이블에 남아 있는 플레이어 중 칩을 가진 사람이 한 명뿐이면 해당 플레이어의 ID를 반환합니다. */
export function matchWinner(seats: readonly SeatState[]) {
  const active = seats.filter(isSeatActive);
  return active.length === 1 ? (active[0]?.id ?? null) : null;
}
