// cspell:words holdem preflop
import { SUITS } from "../constants/holdem.ts";
import type { Card } from "../types/card.ts";
import type { LegalActions, PlayerAction, SeatTableView } from "../types/game.ts";
import type { HandCategory } from "../types/hand-rank.ts";
import { evaluateBestHand } from "./evaluate-best-hand.ts";

/** Relative strength for pot odds, with room for draws below a made straight. */
const categoryStrength = {
  "high-card": 0.12,
  "one-pair": 0.39,
  "two-pair": 0.62,
  "three-of-a-kind": 0.75,
  straight: 0.82,
  flush: 0.88,
  "full-house": 0.94,
  "four-of-a-kind": 0.98,
  "straight-flush": 0.99,
  "royal-flush": 1,
} satisfies Record<HandCategory, number>;

/** Counts only runs with two possible ends, including 2-5 and 10-K. */
function hasOpenEndedDraw(cards: readonly Card[]) {
  const ranks = new Set<number>(cards.map(({ rank }) => rank));

  for (const start of ranks) {
    if (start <= 10 && ranks.has(start + 1) && ranks.has(start + 2) && ranks.has(start + 3)) {
      return true;
    }
  }

  return false;
}

/** Estimates strength from the viewer's cards and public information. */
function handStrength(view: SeatTableView) {
  const holeCards = view.seats.find(({ id }) => id === view.viewerSeatId)?.holeCards;
  const [first, second] = holeCards ?? [];

  if (first === undefined || second === undefined) {
    return 0;
  }

  const board = view.communityCards;

  if (board.length < 3) {
    const active = view.seats.filter(
      ({ hasFolded, isSittingOut }) => hasFolded === false && isSittingOut === false,
    ).length;
    const highCards = Number(first.rank >= 11) + Number(second.rank >= 11);
    const suited = first.suit === second.suit;
    const connected = Math.abs(first.rank - second.rank) === 1;
    const score =
      first.rank === second.rank
        ? 0.48 + first.rank * 0.035
        : (first.rank + second.rank) / 60 +
          highCards * 0.1 +
          (suited ? 0.08 : 0) +
          (connected ? 0.06 : 0);

    return Math.max(0, score - Math.max(0, active - 2) * 0.03);
  }

  const cards = [first, second, ...board];
  const { category } = evaluateBestHand(cards);
  const strength = categoryStrength[category];

  if (board.length === 5) {
    return strength;
  }

  const flushDraw = SUITS.some((suit) => cards.filter((card) => card.suit === suit).length === 4);
  const straightDraw = strength < categoryStrength.straight && hasOpenEndedDraw(cards);

  return Math.min(1, strength + (flushDraw ? 0.19 : 0) + (straightDraw ? 0.17 : 0));
}

/**
 * Chooses a legal action for the viewer on a live betting turn.
 *
 * @throws `RangeError` - Synchronously throws if no legal action is available.
 */
export function decideBotAction(
  view: SeatTableView,
  legalActions: LegalActions,
  rng: () => number = Math.random,
): PlayerAction {
  const { canCheck, canFold, canBet, canRaise, canAllIn, callAmount } = legalActions;
  const minimum = Math.ceil(legalActions.minBetTo);
  const maximum = Math.floor(legalActions.maxBetTo);
  const canSizeBet = (canBet || canRaise) && minimum <= maximum;
  const roll = rng();
  const strength = handStrength(view);
  const odds = callAmount > 0 ? callAmount / (view.pot + callAmount) : 0;
  const edge = strength + (roll - 0.5) * 0.08 - odds;

  if (canCheck === false && canFold && edge < 0) {
    return { type: "fold" };
  }

  const valueBet = strength >= 0.6 && edge >= 0.12;
  const bluff = canCheck && roll < 0.04;
  const mustBet = canCheck === false && callAmount === 0 && canFold === false;

  if (valueBet || bluff || mustBet) {
    const increment = Math.max(
      view.config.bigBlind,
      (view.pot + callAmount) * (valueBet ? 0.7 : 0.3),
    );
    const target = Math.round(view.currentBet + increment);

    if (canAllIn && valueBet && (canSizeBet === false || target >= maximum)) {
      return { type: "all-in" };
    }

    if (canSizeBet) {
      const amount = Math.min(maximum, Math.max(minimum, target));
      return { type: canBet ? "bet" : "raise", amount };
    }
  }

  if (canCheck) {
    return { type: "check" };
  }

  if (callAmount > 0) {
    return { type: "call" };
  }

  if (canFold) {
    return { type: "fold" };
  }

  if (canAllIn) {
    return { type: "all-in" };
  }

  throw new RangeError("No legal action available.");
}
