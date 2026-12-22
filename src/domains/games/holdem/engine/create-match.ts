// cspell:words preflop
import { DEFAULT_MATCH_CONFIG, MAX_SEATS, MIN_SEATS } from "../constants/holdem.ts";
import type { GameState, MatchConfig, SeatId, SeatSetup } from "../types/game.ts";
import { startNextHand } from "./start-next-hand.ts";

/**
 * Starts the first hand with the first active seat on the button.
 *
 * @param config - Overrides the default starting stack and blinds.
 * @param rng - Supplies shuffle draws in `[0, 1)` and defaults to `Math.random`.
 *
 * @throws `RangeError` synchronously if the seat count is outside the allowed range,
 * a seat ID is blank or repeated, or a shuffle draw is invalid.
 */
export function createMatch(
  seats: readonly SeatSetup[],
  config?: Partial<MatchConfig>,
  rng: () => number = Math.random,
): GameState {
  if (seats.length < MIN_SEATS || seats.length > MAX_SEATS) {
    throw new RangeError("Invalid number of seats.");
  }

  const settings = { ...DEFAULT_MATCH_CONFIG, ...config };
  const ids = new Set<SeatId>();
  const players = seats.map(({ id, name, kind, stack }) => {
    if (id.trim().length === 0 || ids.has(id)) {
      throw new RangeError("Seat IDs must be nonempty and unique.");
    }

    ids.add(id);
    return {
      id,
      name,
      kind,
      stack: stack ?? settings.startingStack,
      holeCards: [],
      streetBet: 0,
      totalBet: 0,
      hasFolded: false,
      isAllIn: false,
      hasActed: false,
      isSittingOut: false,
    };
  });

  return startNextHand(
    {
      config: settings,
      handNumber: 0,
      buttonIndex: 0,
      smallBlindSeatId: "",
      bigBlindSeatId: "",
      street: "preflop",
      deck: [],
      communityCards: [],
      pot: 0,
      currentBet: 0,
      minRaiseIncrement: settings.bigBlind,
      actingSeatId: null,
      seats: players,
      log: [],
      result: null,
      matchWinnerId: null,
    },
    rng,
  );
}
