// cspell:words preflop
import { DEFAULT_MATCH_CONFIG, MAX_SEATS, MIN_SEATS } from "../constants/holdem.ts";
import type { GameState, MatchConfig, SeatId, SeatSetup } from "../types/game.ts";
import { startNextHand } from "./start-next-hand.ts";

/** 생략한 설정에만 기본값을 적용하고 입력한 칩 수를 각각 검증합니다. */
function readSetting(config: Partial<MatchConfig>, key: keyof MatchConfig) {
  const value = Object.hasOwn(config, key) ? config[key] : DEFAULT_MATCH_CONFIG[key];
  if (value === undefined || !Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${key} must be a positive safe integer.`);
  }

  return value;
}

/**
 * 첫 번째 활성 좌석에 딜러 버튼을 놓고 첫 핸드를 시작합니다.
 *
 * @param seats - 스택을 지정할 때는 0 이상의 안전한 정수를 사용합니다. 칩이 없는 좌석은 핸드에 참여하지 않습니다.
 * @param config - 설정값은 양의 안전한 정수여야 하며 스몰 블라인드는 빅 블라인드를 초과할 수 없습니다.
 * @param rng - 카드를 섞을 때 `[0, 1)` 범위의 난수를 제공합니다. 생략하면 `Math.random`을 사용합니다.
 *
 * @throws `RangeError`
 * 다음 중 하나에 해당하면 동기적으로 던집니다.
 *
 * - 좌석 수가 허용 범위를 벗어납니다.
 * - 좌석 ID가 빈 문자열이거나 공백으로만 이루어져 있습니다.
 * - 좌석 ID가 중복됩니다.
 * - 스택, 블라인드 또는 카드 섞기에 쓰는 난수가 유효하지 않습니다.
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
