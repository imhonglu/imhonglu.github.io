import type { PublicSeatView, SeatTableView } from "../types/game.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";

/** 정산 문구에 필요한 좌석 순서와 핸드 및 매치 결과입니다. */
interface HandResultView extends Pick<SeatTableView, "result" | "matchWinnerId"> {
  readonly seats: readonly Pick<PublicSeatView, "id" | "name">[];
}

/** 테이블 상태와 하단 수령액 요약을 반환합니다. 정산 전에는 `null`을 반환합니다. */
export function describeHandResult(view: HandResultView, labels: HoldemLabels) {
  const { result, matchWinnerId, seats } = view;

  if (!result) {
    return null;
  }

  const winners = seats
    .filter(({ id }) => result.winners.includes(id))
    .map(({ id, name }) => {
      const hand = result.showdowns.find(({ seatId }) => seatId === id)?.hand;
      const description = hand ? `${name} (${labels.categories[hand.category]})` : name;

      return { description, payout: result.payouts[id] };
    });
  const names = winners.map(({ description }) => description).join(", ");
  // 팟마다 승자가 다른 경우는 분할 팟에 해당하지 않습니다.
  const hasSplitPot = result.potBreakdown.some(({ winners }) => winners.length > 1);
  const title = hasSplitPot ? labels.splitPot : labels.winner;
  const end = matchWinnerId === null ? "" : `${labels.matchOver} / `;
  const summary =
    result.reason === "fold"
      ? `${names} - ${labels.wonByFold} (+${result.potAwarded})`
      : winners.map(({ description, payout }) => `${description} +${payout}`).join(", ");

  return { status: `${end}${title} - ${names}`, summary };
}
