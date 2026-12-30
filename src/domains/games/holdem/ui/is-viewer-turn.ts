import type { SeatTableView } from "../types/game.ts";

/** 진행 중인 핸드에서 내 좌석이 행동할 차례인지 확인합니다. */
export function isViewerTurn(
  view: Pick<SeatTableView, "result" | "viewerSeatId" | "actingSeatId">,
): boolean {
  return (
    view.result === null && view.viewerSeatId !== null && view.viewerSeatId === view.actingSeatId
  );
}
