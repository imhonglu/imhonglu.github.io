// cspell:words preflop
import { HAND_CATEGORY_SCORE, MAX_SEATS, MIN_SEATS, RANKS, SUITS } from "../constants/holdem.ts";
import type { Card } from "../types/card.ts";
import type {
  ActionLogEntry,
  HandResult,
  LegalActions,
  PotPayout,
  PublicSeatView,
  SeatId,
  SeatTableView,
  SidePot,
  Street,
} from "../types/game.ts";
import type { EvaluatedHand, HandCategory } from "../types/hand-rank.ts";
import type { HostToClientMessage, LobbySeatInfo, LobbySnapshot } from "../types/p2p-protocol.ts";
import type { P2pTableStatus } from "../types/p2p-table-status.ts";
import { normalizeRoomCode } from "./normalize-room-code.ts";
import { parseWireMessage } from "./parse-wire-message.ts";
import { readAction } from "./read-action.ts";
import { readInteger } from "./read-integer.ts";
import { readObject } from "./read-object.ts";
import { readString } from "./read-string.ts";

/** 상속된 필드는 getter를 호출하지 않고 거부합니다. */
function readOwn(record: Record<string, unknown>, key: string) {
  if (!Object.hasOwn(record, key)) {
    throw new TypeError("Expected an own property.");
  }
  return record[key];
}

/** ID나 닉네임이 빈 문자열이거나 공백뿐이면 거부하고, 그 외에는 원래 값을 반환합니다. */
function readNonBlankString(value: unknown) {
  const text = readString(value);
  if (text.trim().length === 0) {
    throw new RangeError("Expected a non-blank string.");
  }
  return text;
}

function readBoolean(value: unknown) {
  if (typeof value === "boolean") {
    return value;
  }
  throw new TypeError("Expected a boolean.");
}

function readChoice<const T extends string | number>(value: unknown, choices: readonly T[]): T {
  const choice = choices.find((item) => item === value);
  if (choice === undefined) {
    throw new RangeError("Unknown value.");
  }
  return choice;
}

function readNullable<T>(value: unknown, read: (input: unknown) => T): T | null {
  return value === null ? null : read(value);
}

/** 입력 배열의 메서드를 호출하지 않고 빈 슬롯을 포함한 모든 인덱스를 검사합니다. */
function readList<T>(value: unknown, read: (item: unknown) => T, min = 0, max = Infinity): T[] {
  if (Array.isArray(value)) {
    const length = readInteger(value.length, min, max);
    const items: T[] = [];
    for (let index = 0; index < length; index++) {
      if (!Object.hasOwn(value, index)) {
        throw new TypeError("Expected an own array element.");
      }
      items.push(read(value[index]));
    }
    return items;
  }
  throw new TypeError("Expected an array.");
}

/** 방 코드를 정규화하고 좌석 목록의 길이가 로비에 명시된 정원을 넘지 않는지 확인합니다. */
function readLobby(value: unknown): LobbySnapshot {
  const lobby = readObject(value);
  const roomCode = normalizeRoomCode(readString(readOwn(lobby, "roomCode")));
  if (roomCode === null) {
    throw new RangeError("Invalid room code.");
  }

  const maxSeats = readInteger(readOwn(lobby, "maxSeats"), MIN_SEATS, MAX_SEATS);
  const seats = readList(
    readOwn(lobby, "seats"),
    (item): LobbySeatInfo => {
      const seat = readObject(item);
      return {
        id: readNonBlankString(readOwn(seat, "id")),
        name: readString(readOwn(seat, "name")),
        kind: readChoice(readOwn(seat, "kind"), ["human", "bot"]),
        isHost: readBoolean(readOwn(seat, "isHost")),
      };
    },
    0,
    maxSeats,
  );

  return {
    roomCode,
    hostPeerId: readNonBlankString(readOwn(lobby, "hostPeerId")),
    status: readChoice(readOwn(lobby, "status"), ["waiting", "playing"]),
    maxSeats,
    seats,
  };
}

function readCard(value: unknown): Card {
  const card = readObject(value);
  return {
    rank: readChoice(readOwn(card, "rank"), RANKS),
    suit: readChoice(readOwn(card, "suit"), SUITS),
  };
}

function readStreet(value: unknown): Street {
  return readChoice(value, ["preflop", "flop", "turn", "river", "showdown"]);
}

/** 홀 카드가 공개되면 실제 장수가 좌석 정보에 명시된 장수와 일치하는지 확인합니다. */
function readSeat(value: unknown): PublicSeatView {
  const seat = readObject(value);
  const holeCardCount = readInteger(readOwn(seat, "holeCardCount"), 0, 2);
  return {
    id: readNonBlankString(readOwn(seat, "id")),
    name: readString(readOwn(seat, "name")),
    kind: readChoice(readOwn(seat, "kind"), ["human", "bot"]),
    stack: readInteger(readOwn(seat, "stack")),
    holeCards: readNullable(readOwn(seat, "holeCards"), (cards) =>
      readList(cards, readCard, holeCardCount, holeCardCount),
    ),
    holeCardCount,
    streetBet: readInteger(readOwn(seat, "streetBet")),
    totalBet: readInteger(readOwn(seat, "totalBet")),
    hasFolded: readBoolean(readOwn(seat, "hasFolded")),
    isAllIn: readBoolean(readOwn(seat, "isAllIn")),
    isSittingOut: readBoolean(readOwn(seat, "isSittingOut")),
  };
}

function readSidePot(value: unknown): SidePot {
  const pot = readObject(value);
  return {
    amount: readInteger(readOwn(pot, "amount")),
    eligibleSeatIds: readList(readOwn(pot, "eligibleSeatIds"), readNonBlankString, 0, MAX_SEATS),
  };
}

function readLogEntry(value: unknown): ActionLogEntry {
  const entry = readObject(value);
  const action = readObject(readOwn(entry, "action"));
  const type = readOwn(action, "type");

  return {
    street: readStreet(readOwn(entry, "street")),
    actorId: readNonBlankString(readOwn(entry, "actorId")),
    actorName: readString(readOwn(entry, "actorName")),
    action: readAction(
      type === "bet" || type === "raise" ? { type, amount: readOwn(action, "amount") } : { type },
    ),
    chipsDelta: readInteger(readOwn(entry, "chipsDelta")),
  };
}

/** "__proto__" 같은 좌석 ID도 일반 데이터 속성의 키로 보존합니다. */
function readPayouts(value: unknown): Readonly<Record<SeatId, number>> {
  const payouts = readObject(value);
  return Object.fromEntries(
    Object.keys(payouts).map((id): [SeatId, number] => [
      readNonBlankString(id),
      readInteger(readOwn(payouts, id)),
    ]),
  );
}

function readPotPayout(value: unknown): PotPayout {
  const payout = readObject(value);
  return {
    potIndex: readInteger(readOwn(payout, "potIndex")),
    amount: readInteger(readOwn(payout, "amount")),
    winners: readList(readOwn(payout, "winners"), readNonBlankString, 0, MAX_SEATS),
    shares: readPayouts(readOwn(payout, "shares")),
  };
}

function isCategory(value: string): value is HandCategory {
  return Object.hasOwn(HAND_CATEGORY_SCORE, value);
}

function isFiveCards(cards: readonly Card[]): cards is EvaluatedHand["bestCards"] {
  return cards.length === 5;
}

/** 쇼다운에서 족보가 유효하고 카드가 정확히 5장인지 확인합니다. */
function readHand(value: unknown): EvaluatedHand {
  const hand = readObject(value);
  const category = readString(readOwn(hand, "category"));
  const bestCards = readList(readOwn(hand, "bestCards"), readCard, 0, 5);
  if (isCategory(category) && isFiveCards(bestCards)) {
    return {
      category,
      score: readInteger(readOwn(hand, "score")),
      bestCards,
      tiebreakers: readList(readOwn(hand, "tiebreakers"), (rank) => readInteger(rank, 1, 14), 1, 5),
    };
  }
  throw new RangeError("Invalid evaluated hand.");
}

function readResult(value: unknown): HandResult {
  const result = readObject(value);
  return {
    reason: readChoice(readOwn(result, "reason"), ["fold", "showdown"]),
    potAwarded: readInteger(readOwn(result, "potAwarded")),
    payouts: readPayouts(readOwn(result, "payouts")),
    potBreakdown: readList(readOwn(result, "potBreakdown"), readPotPayout),
    winners: readList(readOwn(result, "winners"), readNonBlankString, 0, MAX_SEATS),
    showdowns: readList(readOwn(result, "showdowns"), (item) => {
      const summary = readObject(item);
      return {
        seatId: readNonBlankString(readOwn(summary, "seatId")),
        hand: readHand(readOwn(summary, "hand")),
      };
    }),
  };
}

/** 메시지를 받는 좌석에서 볼 수 있는 필드만 복사합니다. */
function readView(value: unknown): SeatTableView {
  const view = readObject(value);
  const config = readObject(readOwn(view, "config"));
  const seats = readList(readOwn(view, "seats"), readSeat, MIN_SEATS, MAX_SEATS);
  return {
    viewerSeatId: readNullable(readOwn(view, "viewerSeatId"), readNonBlankString),
    config: {
      startingStack: readInteger(readOwn(config, "startingStack"), 1),
      smallBlind: readInteger(readOwn(config, "smallBlind"), 1),
      bigBlind: readInteger(readOwn(config, "bigBlind"), 1),
    },
    handNumber: readInteger(readOwn(view, "handNumber"), 1),
    buttonIndex: readInteger(readOwn(view, "buttonIndex"), 0, seats.length - 1),
    smallBlindSeatId: readNonBlankString(readOwn(view, "smallBlindSeatId")),
    bigBlindSeatId: readNonBlankString(readOwn(view, "bigBlindSeatId")),
    street: readStreet(readOwn(view, "street")),
    communityCards: readList(readOwn(view, "communityCards"), readCard, 0, 5),
    pot: readInteger(readOwn(view, "pot")),
    sidePots: readList(readOwn(view, "sidePots"), readSidePot),
    currentBet: readInteger(readOwn(view, "currentBet")),
    minRaiseIncrement: readInteger(readOwn(view, "minRaiseIncrement"), 1),
    actingSeatId: readNullable(readOwn(view, "actingSeatId"), readNonBlankString),
    seats,
    log: readList(readOwn(view, "log"), readLogEntry),
    result: readNullable(readOwn(view, "result"), readResult),
    matchWinnerId: readNullable(readOwn(view, "matchWinnerId"), readNonBlankString),
  };
}

function readLegalActions(value: unknown): LegalActions {
  const actions = readObject(value);
  return {
    canFold: readBoolean(readOwn(actions, "canFold")),
    canCheck: readBoolean(readOwn(actions, "canCheck")),
    callAmount: readInteger(readOwn(actions, "callAmount")),
    canBet: readBoolean(readOwn(actions, "canBet")),
    canRaise: readBoolean(readOwn(actions, "canRaise")),
    minBetTo: readInteger(readOwn(actions, "minBetTo")),
    maxBetTo: readInteger(readOwn(actions, "maxBetTo")),
    canAllIn: readBoolean(readOwn(actions, "canAllIn")),
  };
}

/** 퇴장 안내에 필요한 상태 코드와 닉네임을 검증합니다. */
function readTableStatus(value: unknown): P2pTableStatus {
  const status = readObject(value);
  return {
    code: readChoice(readOwn(status, "code"), ["seat-left"]),
    seatName: readNonBlankString(readOwn(status, "seatName")),
  };
}

/** 호스트가 보낸 업데이트에서 공개 필드만 디코딩하고 입력이 잘못되면 `null`을 반환합니다. */
export function parseHostToClientMessage(raw: unknown): HostToClientMessage | null {
  return parseWireMessage<HostToClientMessage>(raw, (message) => {
    const type = readOwn(message, "type");
    switch (type) {
      case "lobby":
        return { type, lobby: readLobby(readOwn(message, "lobby")) };
      case "table-state":
        return {
          type,
          actionSeq: readInteger(readOwn(message, "actionSeq"), 0),
          view: readView(readOwn(message, "view")),
          legalActions: readLegalActions(readOwn(message, "legalActions")),
          statusMessage: Object.hasOwn(message, "statusMessage")
            ? readNullable(message.statusMessage, readString)
            : null,
          tableStatus: Object.hasOwn(message, "tableStatus")
            ? readNullable(message.tableStatus, readTableStatus)
            : null,
        };
      case "notice":
        return {
          type,
          code: readChoice(readOwn(message, "code"), [
            "room-full",
            "match-in-progress",
            "illegal-action",
            "not-your-turn",
            "host-closed",
          ]),
          message: readString(readOwn(message, "message")),
        };
      default:
        return null;
    }
  });
}
