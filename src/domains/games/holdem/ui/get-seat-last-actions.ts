import type { ActionLogEntry, SeatId, SeatTableView } from "../types/game.ts";

/** 정산 전까지 현재 스트리트의 좌석별 마지막 행동을 반환합니다. */
export function getSeatLastActions(current: SeatTableView): ReadonlyMap<SeatId, ActionLogEntry> {
  if (current.result !== null) {
    return new Map();
  }

  const actions = new Map<SeatId, ActionLogEntry>();
  for (let index = current.log.length - 1; index >= 0; index--) {
    const entry = current.log[index];
    if (entry?.street === current.street && !actions.has(entry.actorId)) {
      actions.set(entry.actorId, entry);
    }
  }

  return actions;
}
