import type { GameState, SeatId, SeatTableView } from "../types/game.ts";
import { calculateSidePots } from "./calculate-side-pots.ts";

/** Projects public table data and the cards visible to a player or spectator. */
export function projectTableView(state: GameState, viewerSeatId: SeatId | null): SeatTableView {
  const isShowdown = state.street === "showdown" && state.result?.reason === "showdown";
  const { pots } = calculateSidePots(
    state.seats.map(({ id, totalBet, hasFolded }) => ({ seatId: id, totalBet, hasFolded })),
  );

  return {
    viewerSeatId,
    config: state.config,
    handNumber: state.handNumber,
    buttonIndex: state.buttonIndex,
    smallBlindSeatId: state.smallBlindSeatId,
    bigBlindSeatId: state.bigBlindSeatId,
    street: state.street,
    communityCards: state.communityCards,
    pot: state.pot,
    sidePots: pots,
    currentBet: state.currentBet,
    minRaiseIncrement: state.minRaiseIncrement,
    actingSeatId: state.actingSeatId,
    seats: state.seats.map((seat) => {
      const holeCardCount = seat.holeCards.length;
      const canSeeCards =
        seat.id === viewerSeatId || (isShowdown && seat.hasFolded === false && holeCardCount > 0);

      return {
        id: seat.id,
        name: seat.name,
        kind: seat.kind,
        stack: seat.stack,
        holeCards: canSeeCards ? [...seat.holeCards] : null,
        holeCardCount,
        streetBet: seat.streetBet,
        totalBet: seat.totalBet,
        hasFolded: seat.hasFolded,
        isAllIn: seat.isAllIn,
        isSittingOut: seat.isSittingOut,
      };
    }),
    log: state.log,
    result: state.result,
    matchWinnerId: state.matchWinnerId,
  };
}
