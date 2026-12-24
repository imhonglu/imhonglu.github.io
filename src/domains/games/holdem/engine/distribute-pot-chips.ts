import type { SeatId } from "../types/game.ts";

/**
 * 팟을 균등하게 나누고 남은 칩은 버튼 왼쪽부터 시계 방향으로 승자에게 하나씩 지급합니다.
 *
 * @param clockwiseOrderFromLeftOfButton - 모든 승자를 포함한 테이블 좌석 순서입니다.
 */
export function distributePotChips(
  amount: number,
  winners: readonly SeatId[],
  clockwiseOrderFromLeftOfButton: readonly SeatId[],
): Record<SeatId, number> {
  const orderedWinners = winners.toSorted(
    (a, b) => clockwiseOrderFromLeftOfButton.indexOf(a) - clockwiseOrderFromLeftOfButton.indexOf(b),
  );
  const share = Math.floor(amount / winners.length);
  const oddChips = amount % winners.length;

  return Object.fromEntries(
    orderedWinners.map((seatId, index) => [seatId, share + (index < oddChips ? 1 : 0)]),
  );
}
