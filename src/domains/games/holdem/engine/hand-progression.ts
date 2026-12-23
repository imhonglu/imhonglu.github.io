// cspell:words preflop
import type {
  GameState,
  HandResult,
  PlayerAction,
  PotPayout,
  SeatId,
  SeatState,
} from "../types/game.ts";
import { calculateSidePots } from "./calculate-side-pots.ts";
import { distributePotChips } from "./distribute-pot-chips.ts";
import { evaluateBestHand } from "./evaluate-best-hand.ts";

/**
 * Lists every seat once in clockwise order, starting left of the given position.
 *
 * @param index - Position to start after, or `-1` to start with the first seat.
 */
export function clockwiseSeats(seats: readonly SeatState[], index: number) {
  return [...seats.slice(index + 1), ...seats.slice(0, index + 1)];
}

/** Returns whether the seat has chips and can join the next hand. */
export function isSeatActive(seat: SeatState) {
  return seat.isSittingOut === false && seat.stack > 0;
}

/** Returns whether the seat can still make betting decisions in this hand. */
export function canSeatAct(seat: SeatState) {
  return seat.hasFolded === false && seat.isAllIn === false && seat.isSittingOut === false;
}

/** Identifies the last player with chips who has not left the table. */
export function matchWinner(seats: readonly SeatState[]) {
  const active = seats.filter(isSeatActive);
  return active.length === 1 ? (active[0]?.id ?? null) : null;
}

/**
 * Records a decision and advances the hand without reopening betting on a short raise.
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
        isAllIn: chips === seat.stack,
      };
    }

    return isFullRaise && canSeatAct(seat) ? { ...seat, hasActed: false } : seat;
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
      currentBet: Math.max(state.currentBet, betTo),
      minRaiseIncrement: isFullRaise ? raiseDelta : state.minRaiseIncrement,
      log: [...state.log, entry],
    },
    actor.id === state.actingSeatId ? current : current - 1,
  );
}

/**
 * Finds the next pending decision, opens the next street or settles the hand.
 *
 * @param after - Seat index after which to look for the next actor.
 */
export function advanceHand(state: GameState, after: number): GameState {
  const live = state.seats.filter((seat) => seat.hasFolded === false);
  const [winner] = live;
  if (live.length === 1 && winner) {
    const winners = [winner.id];
    const shares = { [winner.id]: state.pot };
    return settle(state, "fold", [{ potIndex: 0, amount: state.pot, winners, shares }], []);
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
    seats: state.seats.map((seat) => ({ ...seat, streetBet: 0, hasActed: false })),
    actingSeatId: first?.id ?? null,
  };
}

/** Runs out the board and ranks only eligible hands for each contested pot. */
function showdown(state: GameState): GameState {
  const count = 5 - state.communityCards.length;
  const communityCards = [...state.communityCards, ...state.deck.slice(0, count)];
  const { pots, uncalledRefunds } = calculateSidePots(
    state.seats.map(({ id, totalBet, hasFolded }) => ({ seatId: id, totalBet, hasFolded })),
  );
  const refunds = new Map(Object.entries(uncalledRefunds));
  const seats = state.seats.map((seat) => ({
    ...seat,
    stack: seat.stack + (refunds.get(seat.id) ?? 0),
  }));
  const showdowns = seats
    .filter((seat) => seat.hasFolded === false)
    .map((seat) => ({
      seatId: seat.id,
      hand: evaluateBestHand([...seat.holeCards, ...communityCards]),
    }));
  const order = clockwiseSeats(seats, state.buttonIndex).map((seat) => seat.id);
  const breakdown = pots.map(({ amount, eligibleSeatIds }, potIndex) => {
    const eligible = showdowns.filter(({ seatId }) => eligibleSeatIds.includes(seatId));
    const best = Math.max(...eligible.map(({ hand }) => hand.score));
    const winners = eligible.filter(({ hand }) => hand.score === best).map(({ seatId }) => seatId);
    return { potIndex, amount, winners, shares: distributePotChips(amount, winners, order) };
  });

  return settle(
    {
      ...state,
      street: "showdown",
      seats,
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
