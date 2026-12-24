import type { GameState, PlayerAction, SeatState } from "../types/game.ts";
import { advanceHand } from "./advance-hand.ts";
import { canSeatAct } from "./can-seat-act.ts";

/**
 * Records a decision and advances the hand, preserving prior bet levels across short raises.
 *
 * @param actor - The seat object from `state.seats` making the decision.
 * @param chips - Additional chips to commit after accounting for the seat's street bet.
 */
export function recordAction(
  state: GameState,
  actor: SeatState,
  action: PlayerAction,
  chips: number,
): GameState {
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
        hasFolded: action.type === "fold",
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
    action,
    chipsDelta: chips,
  };
  // An out-of-turn departure leaves the pending decision with the same player.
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
