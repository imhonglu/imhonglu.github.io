import type { GameState, PlayerAction, SeatState } from "../types/game.ts";
import { advanceHand } from "./advance-hand.ts";
import { canSeatAct } from "./can-seat-act.ts";

/**
 * 액션을 기록하고 핸드를 진행합니다.
 *
 * @remarks
 * 레이즈 폭이 최소 인상 폭에 못 미치면 다른 플레이어가 액션을 취했을 때의 베팅액을 유지합니다.
 *
 * @param actor - `state.seats`에서 액션을 취하는 플레이어의 좌석 객체입니다.
 * @param chips - 이번 스트리트에 이미 베팅한 금액을 제외하고 추가로 낼 칩 수입니다.
 */
export function recordAction(
  state: GameState,
  actor: SeatState,
  action: PlayerAction,
  chips: number,
): GameState {
  const { type } = action;
  const betTo = actor.streetBet + chips;
  const currentBet = Math.max(state.currentBet, betTo);
  const raiseDelta = betTo - state.currentBet;
  const isFullRaise = raiseDelta > 0 && raiseDelta >= state.minRaiseIncrement;
  const seats = state.seats.map((seat) => {
    if (seat === actor) {
      return {
        ...seat,
        stack: seat.stack - chips,
        streetBet: betTo,
        totalBet: seat.totalBet + chips,
        hasFolded: type === "fold",
        hasActed: true,
        actedAtBet: currentBet,
        isAllIn: chips === seat.stack,
      };
    }

    return isFullRaise && canSeatAct(seat) ? { ...seat, hasActed: false, actedAtBet: null } : seat;
  });

  const entry = {
    street: state.street,
    actorId: actor.id,
    actorName: actor.name,
    action: type === "bet" || type === "raise" ? { type, amount: action.amount } : { type },
    chipsDelta: chips,
  };
  // 자기 차례가 아닌 플레이어가 나가도 현재 플레이어의 차례는 그대로 유지합니다.
  const current = seats.findIndex((seat) => seat.id === state.actingSeatId);
  return advanceHand(
    {
      ...state,
      seats,
      pot: state.pot + chips,
      currentBet,
      minRaiseIncrement: isFullRaise ? raiseDelta : state.minRaiseIncrement,
      log: [...state.log, entry],
    },
    actor.id === state.actingSeatId ? current : current - 1,
  );
}
