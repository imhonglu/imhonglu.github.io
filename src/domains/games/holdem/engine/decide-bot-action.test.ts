// cspell:words holdem preflop
import { describe, expect, it } from "vitest";

import { DEFAULT_MATCH_CONFIG } from "../constants/holdem.ts";
import type { Card } from "../types/card.ts";
import type { LegalActions, PublicSeatView, SeatTableView } from "../types/game.ts";
import { decideBotAction } from "./decide-bot-action.ts";

const aces: readonly Card[] = [
  { rank: 14, suit: "clubs" },
  { rank: 14, suit: "hearts" },
];
const weak: readonly Card[] = [
  { rank: 7, suit: "clubs" },
  { rank: 2, suit: "hearts" },
];

const opponent: PublicSeatView = {
  id: "other",
  name: "Other",
  kind: "human",
  stack: 900,
  holeCards: null,
  holeCardCount: 2,
  streetBet: 100,
  totalBet: 100,
  hasFolded: false,
  isAllIn: false,
  isSittingOut: false,
};

/** Places the viewer after an opponent with hidden cards. */
function table(holeCards: readonly Card[], communityCards: readonly Card[] = []): SeatTableView {
  return {
    viewerSeatId: "bot",
    config: DEFAULT_MATCH_CONFIG,
    handNumber: 1,
    buttonIndex: 0,
    smallBlindSeatId: "other",
    bigBlindSeatId: "bot",
    street:
      communityCards.length === 0
        ? "preflop"
        : communityCards.length === 3
          ? "flop"
          : communityCards.length === 4
            ? "turn"
            : "river",
    communityCards,
    pot: 120,
    sidePots: [],
    currentBet: 100,
    minRaiseIncrement: 80,
    actingSeatId: "bot",
    seats: [
      opponent,
      {
        ...opponent,
        id: "bot",
        name: "Bot",
        kind: "bot",
        stack: 980,
        streetBet: 20,
        totalBet: 20,
        holeCards,
      },
    ],
    log: [],
    result: null,
    matchWinnerId: null,
  };
}

const facingBet: LegalActions = {
  canFold: true,
  canCheck: false,
  callAmount: 80,
  canBet: false,
  canRaise: true,
  minBetTo: 180,
  maxBetTo: 1000,
  canAllIn: true,
};
const free: LegalActions = {
  ...facingBet,
  canCheck: true,
  callAmount: 0,
  canBet: true,
  canRaise: false,
  minBetTo: 20,
};

describe("decideBotAction", () => {
  it("raises pocket aces and moves all-in when a full raise is unavailable", () => {
    const view = table(aces);
    expect(decideBotAction(view, facingBet, () => 0)).toEqual({ type: "raise", amount: 240 });
    const short = { ...facingBet, canRaise: false, maxBetTo: 150 };
    expect(decideBotAction(view, short, () => 0)).toEqual({ type: "all-in" });
    expect(decideBotAction(view, { ...short, canAllIn: false }, () => 0)).toEqual({ type: "call" });
  });

  it("folds seven-deuce to a large bet but calls at a low price", () => {
    const view = table(weak);
    expect(decideBotAction(view, facingBet, () => 0.99)).toEqual({ type: "fold" });
    expect(decideBotAction({ ...view, pot: 900 }, facingBet, () => 0.5)).toEqual({ type: "call" });
  });

  it("discounts a marginal hand only for opponents still in the pot", () => {
    const view = { ...table(weak), pot: 520 };
    const extra = { ...opponent, id: "third" };
    const seats = [...view.seats, extra];
    expect(decideBotAction({ ...view, seats }, facingBet, () => 0.5)).toEqual({ type: "fold" });
    const folded = [...view.seats, { ...extra, hasFolded: true }];
    expect(decideBotAction({ ...view, seats: folded }, facingBet, () => 0.5)).toEqual({
      type: "call",
    });
  });

  it("checks for free or makes a small bluff", () => {
    const view = { ...table(weak), currentBet: 0 };
    expect(decideBotAction(view, free, () => 0.5)).toEqual({ type: "check" });
    expect(decideBotAction(view, free, () => 0)).toEqual({ type: "bet", amount: 36 });
  });

  it("calls with live draws but folds a missed river", () => {
    const flop: Card[] = [
      { rank: 5, suit: "clubs" },
      { rank: 6, suit: "diamonds" },
      { rank: 8, suit: "clubs" },
    ];
    const turn: Card[] = [...flop, { rank: 12, suit: "clubs" }];
    const river: Card[] = [...turn, { rank: 13, suit: "hearts" }];
    const price = { ...facingBet, callAmount: 40 };
    expect(decideBotAction(table(weak, flop), price, () => 0.5)).toEqual({ type: "call" });
    expect(decideBotAction(table(weak, turn), facingBet, () => 0.5)).toEqual({ type: "call" });
    expect(decideBotAction(table(weak, river), price, () => 0.5)).toEqual({ type: "fold" });
  });

  it("value bets a made flush within a single legal chip total", () => {
    const view = table(weak, [
      { rank: 5, suit: "clubs" },
      { rank: 6, suit: "clubs" },
      { rank: 8, suit: "clubs" },
      { rank: 12, suit: "clubs" },
    ]);
    const fixed = { ...free, minBetTo: 60, maxBetTo: 60, canAllIn: false };
    expect(decideBotAction({ ...view, currentBet: 0 }, fixed, () => 0.5)).toEqual({
      type: "bet",
      amount: 60,
    });
  });

  it.each(Array.from({ length: 50 }, (_, seed) => seed))(
    "returns only legal actions for seed %i",
    (seed: number) => {
      const rng = () => ((seed * 17) % 50) / 50;
      const view = { ...table(seed % 2 === 0 ? weak : aces), pot: 120 + seed };
      const available = [
        free,
        { ...free, canBet: false, canAllIn: false },
        facingBet,
        { ...facingBet, canRaise: false, canAllIn: false },
        { ...facingBet, minBetTo: 300, maxBetTo: 300 + seed },
        { ...facingBet, maxBetTo: 180 + seed, canAllIn: false },
        { ...facingBet, canRaise: false, maxBetTo: 150 },
      ];

      for (const legal of available) {
        const action = decideBotAction(
          { ...view, currentBet: legal.canCheck ? 0 : 100 },
          legal,
          rng,
        );
        const allowed = {
          fold: legal.canFold && legal.canCheck === false,
          check: legal.canCheck,
          call: legal.callAmount > 0,
          bet: legal.canBet,
          raise: legal.canRaise,
          "all-in": legal.canAllIn,
        };
        expect(allowed[action.type]).toBe(true);

        const validAmount =
          action.type === "bet" || action.type === "raise"
            ? Number.isInteger(action.amount) &&
              action.amount >= legal.minBetTo &&
              action.amount <= legal.maxBetTo
            : true;
        expect(validAmount).toBe(true);
      }
    },
  );
});
