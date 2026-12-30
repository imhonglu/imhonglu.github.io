import { RANKS, SUITS } from "../constants/cards.ts";
import { HOLDEM_STREETS, type Street } from "../constants/holdem-streets.ts";
import { HAND_CATEGORY_SCORE, MAX_SEATS, MIN_SEATS } from "../constants/holdem.ts";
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
} from "../types/game.ts";
import type { EvaluatedHand, HandCategory } from "../types/hand-rank.ts";
import type { HostToClientMessage, LobbySeatInfo, LobbySnapshot } from "../types/p2p-protocol.ts";
import type { P2pTableStatus } from "../types/p2p-table-status.ts";
import { normalizeRoomCode } from "./normalize-room-code.ts";
import { parseWireMessage } from "./parse-wire-message.ts";
import { readAction } from "./read-action.ts";
import { readInteger } from "./read-integer.ts";
import { readObject, readRequiredOwn } from "./read-object.ts";
import { readString } from "./read-string.ts";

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
  const roomCode = normalizeRoomCode(readString(readRequiredOwn(lobby, "roomCode")));
  if (roomCode === null) {
    throw new RangeError("Invalid room code.");
  }

  const maxSeats = readInteger(readRequiredOwn(lobby, "maxSeats"), MIN_SEATS, MAX_SEATS);
  const seats = readList(
    readRequiredOwn(lobby, "seats"),
    (item): LobbySeatInfo => {
      const seat = readObject(item);
      return {
        id: readNonBlankString(readRequiredOwn(seat, "id")),
        name: readString(readRequiredOwn(seat, "name")),
        kind: readChoice(readRequiredOwn(seat, "kind"), ["human", "bot"]),
        isHost: readBoolean(readRequiredOwn(seat, "isHost")),
      };
    },
    0,
    maxSeats,
  );

  return {
    roomCode,
    hostPeerId: readNonBlankString(readRequiredOwn(lobby, "hostPeerId")),
    status: readChoice(readRequiredOwn(lobby, "status"), ["waiting", "playing"]),
    maxSeats,
    seats,
  };
}

function readCard(value: unknown): Card {
  const card = readObject(value);
  return {
    rank: readChoice(readRequiredOwn(card, "rank"), RANKS),
    suit: readChoice(readRequiredOwn(card, "suit"), SUITS),
  };
}

function readStreet(value: unknown): Street {
  return readChoice(value, HOLDEM_STREETS);
}

/** 홀 카드가 공개되면 실제 장수가 좌석 정보에 명시된 장수와 일치하는지 확인합니다. */
function readSeat(value: unknown): PublicSeatView {
  const seat = readObject(value);
  const holeCardCount = readInteger(readRequiredOwn(seat, "holeCardCount"), 0, 2);
  return {
    id: readNonBlankString(readRequiredOwn(seat, "id")),
    name: readString(readRequiredOwn(seat, "name")),
    kind: readChoice(readRequiredOwn(seat, "kind"), ["human", "bot"]),
    stack: readInteger(readRequiredOwn(seat, "stack")),
    holeCards: readNullable(readRequiredOwn(seat, "holeCards"), (cards) =>
      readList(cards, readCard, holeCardCount, holeCardCount),
    ),
    holeCardCount,
    streetBet: readInteger(readRequiredOwn(seat, "streetBet")),
    totalBet: readInteger(readRequiredOwn(seat, "totalBet")),
    hasFolded: readBoolean(readRequiredOwn(seat, "hasFolded")),
    isAllIn: readBoolean(readRequiredOwn(seat, "isAllIn")),
    isSittingOut: readBoolean(readRequiredOwn(seat, "isSittingOut")),
  };
}

function readSidePot(value: unknown): SidePot {
  const pot = readObject(value);
  return {
    amount: readInteger(readRequiredOwn(pot, "amount")),
    eligibleSeatIds: readList(
      readRequiredOwn(pot, "eligibleSeatIds"),
      readNonBlankString,
      0,
      MAX_SEATS,
    ),
  };
}

function readLogEntry(value: unknown): ActionLogEntry {
  const entry = readObject(value);
  const action = readObject(readRequiredOwn(entry, "action"));
  const type = readRequiredOwn(action, "type");

  return {
    street: readStreet(readRequiredOwn(entry, "street")),
    actorId: readNonBlankString(readRequiredOwn(entry, "actorId")),
    actorName: readString(readRequiredOwn(entry, "actorName")),
    action: readAction(
      type === "bet" || type === "raise"
        ? { type, amount: readRequiredOwn(action, "amount") }
        : { type },
    ),
    chipsDelta: readInteger(readRequiredOwn(entry, "chipsDelta")),
  };
}

/** "__proto__" 같은 좌석 ID도 일반 데이터 속성의 키로 보존합니다. */
function readPayouts(value: unknown): Readonly<Record<SeatId, number>> {
  const payouts = readObject(value);
  return Object.fromEntries(
    Object.keys(payouts).map((id): [SeatId, number] => [
      readNonBlankString(id),
      readInteger(readRequiredOwn(payouts, id)),
    ]),
  );
}

function readPotPayout(value: unknown): PotPayout {
  const payout = readObject(value);
  return {
    potIndex: readInteger(readRequiredOwn(payout, "potIndex")),
    amount: readInteger(readRequiredOwn(payout, "amount")),
    winners: readList(readRequiredOwn(payout, "winners"), readNonBlankString, 0, MAX_SEATS),
    shares: readPayouts(readRequiredOwn(payout, "shares")),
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
  const category = readString(readRequiredOwn(hand, "category"));
  const bestCards = readList(readRequiredOwn(hand, "bestCards"), readCard, 0, 5);
  if (isCategory(category) && isFiveCards(bestCards)) {
    return {
      category,
      score: readInteger(readRequiredOwn(hand, "score")),
      bestCards,
      tiebreakers: readList(
        readRequiredOwn(hand, "tiebreakers"),
        (rank) => readInteger(rank, 1, 14),
        1,
        5,
      ),
    };
  }
  throw new RangeError("Invalid evaluated hand.");
}

function readResult(value: unknown): HandResult {
  const result = readObject(value);
  return {
    reason: readChoice(readRequiredOwn(result, "reason"), ["fold", "showdown"]),
    potAwarded: readInteger(readRequiredOwn(result, "potAwarded")),
    payouts: readPayouts(readRequiredOwn(result, "payouts")),
    potBreakdown: readList(readRequiredOwn(result, "potBreakdown"), readPotPayout),
    winners: readList(readRequiredOwn(result, "winners"), readNonBlankString, 0, MAX_SEATS),
    showdowns: readList(readRequiredOwn(result, "showdowns"), (item) => {
      const summary = readObject(item);
      return {
        seatId: readNonBlankString(readRequiredOwn(summary, "seatId")),
        hand: readHand(readRequiredOwn(summary, "hand")),
      };
    }),
  };
}

/** 메시지를 받는 좌석에서 볼 수 있는 필드만 복사합니다. */
function readView(value: unknown): SeatTableView {
  const view = readObject(value);
  const config = readObject(readRequiredOwn(view, "config"));
  const seats = readList(readRequiredOwn(view, "seats"), readSeat, MIN_SEATS, MAX_SEATS);
  return {
    viewerSeatId: readNullable(readRequiredOwn(view, "viewerSeatId"), readNonBlankString),
    config: {
      startingStack: readInteger(readRequiredOwn(config, "startingStack"), 1),
      smallBlind: readInteger(readRequiredOwn(config, "smallBlind"), 1),
      bigBlind: readInteger(readRequiredOwn(config, "bigBlind"), 1),
    },
    handNumber: readInteger(readRequiredOwn(view, "handNumber"), 1),
    buttonIndex: readInteger(readRequiredOwn(view, "buttonIndex"), 0, seats.length - 1),
    smallBlindSeatId: readNonBlankString(readRequiredOwn(view, "smallBlindSeatId")),
    bigBlindSeatId: readNonBlankString(readRequiredOwn(view, "bigBlindSeatId")),
    street: readStreet(readRequiredOwn(view, "street")),
    communityCards: readList(readRequiredOwn(view, "communityCards"), readCard, 0, 5),
    pot: readInteger(readRequiredOwn(view, "pot")),
    sidePots: readList(readRequiredOwn(view, "sidePots"), readSidePot),
    currentBet: readInteger(readRequiredOwn(view, "currentBet")),
    minRaiseIncrement: readInteger(readRequiredOwn(view, "minRaiseIncrement"), 1),
    actingSeatId: readNullable(readRequiredOwn(view, "actingSeatId"), readNonBlankString),
    seats,
    log: readList(readRequiredOwn(view, "log"), readLogEntry),
    result: readNullable(readRequiredOwn(view, "result"), readResult),
    matchWinnerId: readNullable(readRequiredOwn(view, "matchWinnerId"), readNonBlankString),
  };
}

function readLegalActions(value: unknown): LegalActions {
  const actions = readObject(value);
  return {
    canFold: readBoolean(readRequiredOwn(actions, "canFold")),
    canCheck: readBoolean(readRequiredOwn(actions, "canCheck")),
    callAmount: readInteger(readRequiredOwn(actions, "callAmount")),
    canBet: readBoolean(readRequiredOwn(actions, "canBet")),
    canRaise: readBoolean(readRequiredOwn(actions, "canRaise")),
    minBetTo: readInteger(readRequiredOwn(actions, "minBetTo")),
    maxBetTo: readInteger(readRequiredOwn(actions, "maxBetTo")),
    canAllIn: readBoolean(readRequiredOwn(actions, "canAllIn")),
  };
}

/** 퇴장 안내에 필요한 상태 코드와 닉네임을 검증합니다. */
function readTableStatus(value: unknown): P2pTableStatus {
  const status = readObject(value);
  return {
    code: readChoice(readRequiredOwn(status, "code"), ["seat-left"]),
    seatName: readNonBlankString(readRequiredOwn(status, "seatName")),
  };
}

/** 호스트가 보낸 업데이트에서 공개 필드만 디코딩하고 입력이 잘못되면 `null`을 반환합니다. */
export function parseHostToClientMessage(raw: unknown): HostToClientMessage | null {
  return parseWireMessage<HostToClientMessage>(raw, (message) => {
    const type = readRequiredOwn(message, "type");
    switch (type) {
      case "lobby":
        return { type, lobby: readLobby(readRequiredOwn(message, "lobby")) };
      case "table-state":
        return {
          type,
          actionSeq: readInteger(readRequiredOwn(message, "actionSeq"), 0),
          view: readView(readRequiredOwn(message, "view")),
          legalActions: readLegalActions(readRequiredOwn(message, "legalActions")),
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
          code: readChoice(readRequiredOwn(message, "code"), [
            "room-full",
            "match-in-progress",
            "illegal-action",
            "not-your-turn",
            "host-closed",
          ]),
          message: readString(readRequiredOwn(message, "message")),
        };
      default:
        return null;
    }
  });
}
