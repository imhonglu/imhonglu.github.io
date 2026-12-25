import type { GameState, LegalActions, PlayerAction, SeatId, SeatState } from "../types/game.ts";
import { getLegalActions } from "./get-legal-actions.ts";
import { recordAction } from "./record-action.ts";

/**
 * 허용된 액션에 필요한 추가 칩 수를 계산합니다.
 *
 * @throws `RangeError` 액션이나 해당 스트리트의 총 베팅액이 규칙에 어긋나면 동기적으로 던집니다.
 */
function chipsToCommit(action: PlayerAction, seat: SeatState, legal: LegalActions) {
  switch (action.type) {
    case "fold":
      if (legal.canFold) {
        return 0;
      }
      break;
    case "check":
      if (legal.canCheck) {
        return 0;
      }
      break;
    case "call":
      if (legal.callAmount > 0) {
        return Math.min(legal.callAmount, seat.stack);
      }
      break;
    case "bet":
    case "raise":
      if (
        (action.type === "bet" ? legal.canBet : legal.canRaise) &&
        Number.isInteger(action.amount) &&
        action.amount >= legal.minBetTo &&
        action.amount <= legal.maxBetTo
      ) {
        return action.amount - seat.streetBet;
      }
      break;
    case "all-in":
      if (legal.canAllIn) {
        return seat.stack;
      }
  }

  throw new RangeError("Illegal action or target amount.");
}

/**
 * 액션 하나를 적용하고 다음 액션이 필요하거나 핸드가 끝날 때까지 자동으로 진행합니다.
 *
 * @param actorId - 액션을 취할 좌석의 ID입니다. 생략하면 현재 차례인 좌석의 ID를 사용합니다.
 *
 * @throws `Error` 액션을 기다리는 상태가 아니거나 해당 좌석의 차례가 아니면 동기적으로 던집니다.
 * @throws `RangeError` 액션이나 해당 스트리트의 총 베팅액이 규칙에 어긋나면 동기적으로 던집니다.
 */
export function applyAction(state: GameState, action: PlayerAction, actorId?: SeatId): GameState {
  if (
    typeof action !== "object" ||
    action === null ||
    Array.isArray(action) ||
    !Object.hasOwn(action, "type")
  ) {
    throw new RangeError("Expected an action with its own type.");
  }

  if (state.result || state.actingSeatId === null) {
    throw new Error("No action is pending.");
  }

  const actor = state.seats.find(
    ({ id }) => id === state.actingSeatId && (actorId === undefined || actorId === id),
  );
  if (actor === undefined) {
    throw new Error("Seat is out of turn.");
  }

  const { type } = action;
  let decision: PlayerAction;
  if (type === "bet" || type === "raise") {
    if (!Object.hasOwn(action, "amount")) {
      throw new RangeError("Expected a bet or raise with its own amount.");
    }
    decision = { type, amount: action.amount };
  } else {
    decision = { type };
  }

  const chips = chipsToCommit(decision, actor, getLegalActions(state));
  return recordAction(state, actor, decision, chips);
}
