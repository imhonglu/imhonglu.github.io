import type { GameState, LegalActions, SeatId } from "../types/game.ts";

/** Returns the chips needed to call and the legal street totals for the acting seat. */
export function getLegalActions(state: GameState, seatId?: SeatId): LegalActions {
  const targetSeatId = seatId ?? state.actingSeatId;
  const seat =
    state.result === null && targetSeatId && targetSeatId === state.actingSeatId
      ? state.seats.find(({ id }) => id === targetSeatId)
      : undefined;

  if (seat === undefined || seat.hasFolded || seat.isAllIn || seat.isSittingOut) {
    return {
      canFold: false,
      canCheck: false,
      callAmount: 0,
      canBet: false,
      canRaise: false,
      minBetTo: 0,
      maxBetTo: 0,
      canAllIn: false,
    };
  }

  const toCall = Math.max(0, state.currentBet - seat.streetBet);
  const maxBetTo = seat.streetBet + seat.stack;
  const canBet = state.currentBet === 0 && seat.stack > 0;
  const canRaise = state.currentBet > 0 && seat.stack > toCall && !seat.hasActed;
  let minBetTo = 0;
  if (canBet) {
    minBetTo = Math.min(maxBetTo, state.config.bigBlind);
  } else if (canRaise) {
    minBetTo = Math.min(maxBetTo, state.currentBet + state.minRaiseIncrement);
  }

  return {
    canFold: toCall > 0,
    canCheck: toCall === 0,
    callAmount: Math.min(seat.stack, toCall),
    canBet,
    canRaise,
    minBetTo,
    maxBetTo,
    canAllIn: seat.stack > 0 && (!seat.hasActed || seat.stack <= toCall),
  };
}
