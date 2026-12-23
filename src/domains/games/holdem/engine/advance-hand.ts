// cspell:words preflop
import type { GameState, HandResult, PotPayout, SeatId } from "../types/game.ts";
import { calculateSidePots } from "./calculate-side-pots.ts";
import { canSeatAct } from "./can-seat-act.ts";
import { clockwiseSeats } from "./clockwise-seats.ts";
import { distributePotChips } from "./distribute-pot-chips.ts";
import { evaluateBestHand } from "./evaluate-best-hand.ts";
import { matchWinner } from "./match-winner.ts";

/**
 * Finds the next pending decision, opens the next street or settles the hand.
 *
 * @param after - Seat index after which to look for the next actor.
 */
export function advanceHand(state: GameState, after: number): GameState {
  const live = state.seats.filter((seat) => seat.hasFolded === false);
  const [winner] = live;
  if (live.length === 1 && winner) {
    const { refundedState, pots, order } = preparePots(state);
    const winners = [winner.id];
    const breakdown = pots.map(({ amount }, potIndex) => ({
      potIndex,
      amount,
      winners,
      shares: distributePotChips(amount, winners, order),
    }));

    return settle(refundedState, "fold", breakdown, []);
  }

  const remaining = clockwiseSeats(state.seats, after).filter(canSeatAct);
  const next = remaining.find(
    (seat) =>
      seat.streetBet < state.currentBet || (remaining.length > 1 && seat.hasActed === false),
  );
  if (next) {
    return { ...state, actingSeatId: next.id };
  }

  if (remaining.length <= 1 || state.street === "river") {
    return showdown(state);
  }

  const street = state.street === "preflop" ? "flop" : state.street === "flop" ? "turn" : "river";
  const count = street === "flop" ? 3 : 1;
  const first = clockwiseSeats(state.seats, state.buttonIndex).find(canSeatAct);
  return {
    ...state,
    street,
    communityCards: [...state.communityCards, ...state.deck.slice(0, count)],
    deck: state.deck.slice(count),
    currentBet: 0,
    minRaiseIncrement: state.config.bigBlind,
    seats: state.seats.map((seat) => ({
      ...seat,
      streetBet: 0,
      hasActed: false,
      actedAtBet: null,
    })),
    actingSeatId: first?.id ?? null,
  };
}

/** Returns unmatched chips to their owners before any contested pot is awarded. */
function preparePots(state: GameState) {
  const { pots, uncalledRefunds } = calculateSidePots(
    state.seats.map(({ id, totalBet, hasFolded }) => ({ seatId: id, totalBet, hasFolded })),
  );
  const refunds = new Map(Object.entries(uncalledRefunds));
  const seats = state.seats.map((seat) => ({
    ...seat,
    stack: seat.stack + (refunds.get(seat.id) ?? 0),
  }));
  const order = clockwiseSeats(seats, state.buttonIndex).map((seat) => seat.id);

  return { refundedState: { ...state, seats }, pots, order };
}

/** Runs out the board and ranks only eligible hands for each contested pot. */
function showdown(state: GameState): GameState {
  const count = 5 - state.communityCards.length;
  const communityCards = [...state.communityCards, ...state.deck.slice(0, count)];
  const { refundedState, pots, order } = preparePots(state);
  const showdowns = refundedState.seats
    .filter((seat) => seat.hasFolded === false)
    .map((seat) => ({
      seatId: seat.id,
      hand: evaluateBestHand([...seat.holeCards, ...communityCards]),
    }));
  const breakdown = pots.map(({ amount, eligibleSeatIds }, potIndex) => {
    const eligible = showdowns.filter(({ seatId }) => eligibleSeatIds.includes(seatId));
    const best = Math.max(...eligible.map(({ hand }) => hand.score));
    const winners = eligible.filter(({ hand }) => hand.score === best).map(({ seatId }) => seatId);
    return { potIndex, amount, winners, shares: distributePotChips(amount, winners, order) };
  });

  return settle(
    {
      ...refundedState,
      street: "showdown",
      communityCards,
      deck: state.deck.slice(count),
    },
    "showdown",
    breakdown,
    showdowns,
  );
}

/** Credits pot shares once, keeping unmatched chips out of the reported winnings. */
function settle(
  state: GameState,
  reason: HandResult["reason"],
  potBreakdown: readonly PotPayout[],
  showdowns: HandResult["showdowns"],
): GameState {
  const payouts = new Map<SeatId, number>();
  if (reason === "fold" && potBreakdown.length === 0) {
    const winner = state.seats.find((seat) => !seat.hasFolded);
    if (winner) {
      payouts.set(winner.id, 0);
    }
  }

  for (const { shares } of potBreakdown) {
    for (const [id, amount] of Object.entries(shares)) {
      payouts.set(id, (payouts.get(id) ?? 0) + amount);
    }
  }

  const seats = state.seats.map((seat) => ({
    ...seat,
    stack: seat.stack + (payouts.get(seat.id) ?? 0),
  }));
  return {
    ...state,
    seats,
    pot: 0,
    actingSeatId: null,
    matchWinnerId: matchWinner(seats),
    result: {
      reason,
      potAwarded: potBreakdown.reduce((sum, pot) => sum + pot.amount, 0),
      payouts: Object.fromEntries(payouts),
      potBreakdown,
      winners: [...payouts.keys()],
      showdowns,
    },
  };
}
