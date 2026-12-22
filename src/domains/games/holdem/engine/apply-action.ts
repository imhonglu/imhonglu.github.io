import type { GameState, LegalActions, PlayerAction, SeatId, SeatState } from "../types/game.ts";
import { getLegalActions } from "./get-legal-actions.ts";
import { recordAction } from "./hand-progression.ts";

/**
 * Converts a legal decision to the number of additional chips to commit.
 *
 * @throws `RangeError` synchronously if the decision or street total is illegal.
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
 * Applies one decision and advances through all forced transitions.
 *
 * @param actorId - Identifies the acting seat and defaults to the seat whose turn is pending.
 *
 * @throws `Error` synchronously if no action is pending or the seat is out of turn.
 * @throws `RangeError` synchronously if the decision or street total is illegal.
 */
export function applyAction(state: GameState, action: PlayerAction, actorId?: SeatId): GameState {
  if (state.result || state.actingSeatId === null) {
    throw new Error("No action is pending.");
  }

  const actor = state.seats.find(
    ({ id }) => id === state.actingSeatId && (actorId === undefined || actorId === id),
  );
  if (actor === undefined) {
    throw new Error("Seat is out of turn.");
  }

  const decision = { ...action };
  const chips = chipsToCommit(decision, actor, getLegalActions(state));
  return recordAction(state, actor, decision, chips);
}
