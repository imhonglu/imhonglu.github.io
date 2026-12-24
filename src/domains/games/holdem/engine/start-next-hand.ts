// cspell:words preflop
import type { GameState } from "../types/game.ts";
import { advanceHand } from "./advance-hand.ts";
import { canSeatAct } from "./can-seat-act.ts";
import { clockwiseSeats } from "./clockwise-seats.ts";
import { createDeck } from "./create-deck.ts";
import { isSeatActive } from "./is-seat-active.ts";
import { shuffleDeck } from "./shuffle-deck.ts";

/**
 * 각자의 보유 칩 한도 내에서 블라인드를 받고 핸드를 시작하며, 참여자가 두 명 미만이면 대전을 종료합니다.
 *
 * @param rng - 카드를 섞을 때 `[0, 1)` 범위의 난수를 제공합니다. 기본값은 `Math.random`입니다.
 *
 * @throws `RangeError` - 카드를 섞을 때 난숫값이 유효하지 않으면 동기적으로 던집니다.
 */
export function startNextHand(state: GameState, rng: () => number = Math.random): GameState {
  const table = state.seats.map((seat) =>
    seat.stack <= 0 ? { ...seat, isSittingOut: true } : seat,
  );
  const active = clockwiseSeats(table, state.handNumber === 0 ? -1 : state.buttonIndex).filter(
    isSeatActive,
  );
  const [button, second, third] = active;

  if (button === undefined || second === undefined) {
    return { ...state, seats: table, actingSeatId: null, matchWinnerId: button?.id ?? null };
  }

  const smallBlind = third ? second : button;
  const bigBlind = third ?? second;
  const { config } = state;
  const deck = shuffleDeck(createDeck(), rng);
  const dealOrder = [...active.slice(1), button];
  const dealt = deck.splice(0, 2 * active.length);
  const seats = table.map((seat) => {
    const blind = seat === smallBlind ? config.smallBlind : seat === bigBlind ? config.bigBlind : 0;
    const chips = Math.min(blind, Math.max(0, seat.stack));
    return {
      ...seat,
      stack: seat.stack - chips,
      holeCards: dealt.filter((_, i) => dealOrder[i % active.length] === seat),
      streetBet: chips,
      totalBet: chips,
      hasFolded: seat.isSittingOut,
      isAllIn: chips > 0 && chips === seat.stack,
      hasActed: false,
      actedAtBet: null,
    };
  });

  const posted = Math.max(...seats.map((seat) => seat.streetBet));
  // 빅 블라인드를 일부만 내도 사이드 팟을 두고 경쟁할 때는 빅 블라인드 전액을 최소 베팅액으로 적용합니다.
  const currentBet = seats.filter(canSeatAct).length > 1 ? config.bigBlind : posted;
  return advanceHand(
    {
      config,
      handNumber: state.handNumber + 1,
      buttonIndex: table.indexOf(button),
      smallBlindSeatId: smallBlind.id,
      bigBlindSeatId: bigBlind.id,
      street: "preflop",
      deck,
      communityCards: [],
      pot: seats.reduce((sum, seat) => sum + seat.totalBet, 0),
      currentBet,
      minRaiseIncrement: config.bigBlind,
      actingSeatId: null,
      seats,
      log: [],
      result: null,
      matchWinnerId: null,
    },
    table.indexOf(bigBlind),
  );
}
