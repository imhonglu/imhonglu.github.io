// cspell:words preflop
import { DEFAULT_MATCH_CONFIG, MAX_SEATS, MIN_SEATS } from "../constants/holdem.ts";
import type { GameState, MatchConfig, SeatId, SeatSetup } from "../types/game.ts";
import { startNextHand } from "./start-next-hand.ts";

/** Defaults only omitted settings and validates each supplied chip amount. */
function readSetting(config: Partial<MatchConfig>, key: keyof MatchConfig) {
  const value = Object.hasOwn(config, key) ? config[key] : DEFAULT_MATCH_CONFIG[key];
  if (value === undefined || !Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${key} must be a positive safe integer.`);
  }

  return value;
}

/**
 * Starts the first hand with the first active seat on the button.
 *
 * @param seats - Each explicit stack must be a nonnegative safe integer. Empty seats sit out.
 * @param config - Overrides must be positive safe integers with the small blind at most the big blind.
 * @param rng - Supplies shuffle draws in `[0, 1)` and defaults to `Math.random`.
 *
 * @throws `RangeError` synchronously if the seat count is outside the allowed range,
 * a seat ID is blank or repeated, or a stack, blind or shuffle draw is invalid.
 */
export function createMatch(
  seats: readonly SeatSetup[],
  config: Partial<MatchConfig> = {},
  rng: () => number = Math.random,
): GameState {
  if (seats.length < MIN_SEATS || seats.length > MAX_SEATS) {
    throw new RangeError("Invalid number of seats.");
  }

  const settings = {
    startingStack: readSetting(config, "startingStack"),
    smallBlind: readSetting(config, "smallBlind"),
    bigBlind: readSetting(config, "bigBlind"),
  };
  if (settings.smallBlind > settings.bigBlind) {
    throw new RangeError("The small blind cannot exceed the big blind.");
  }

  const ids = new Set<SeatId>();
  const players = seats.map((seat) => {
    const { id, name, kind } = seat;
    if (id.trim().length === 0 || ids.has(id)) {
      throw new RangeError("Seat IDs must be nonempty and unique.");
    }

    const stack = Object.hasOwn(seat, "stack") ? seat.stack : settings.startingStack;
    if (stack === undefined || !Number.isSafeInteger(stack) || stack < 0) {
      throw new RangeError("Seat stacks must be nonnegative safe integers.");
    }

    ids.add(id);
    return {
      id,
      name,
      kind,
      stack,
      holeCards: [],
      streetBet: 0,
      totalBet: 0,
      hasFolded: false,
      isAllIn: false,
      hasActed: false,
      actedAtBet: null,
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
