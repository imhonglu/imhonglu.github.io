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
import { normalizeRoomCode } from "./normalize-room-code.ts";
import { parseWireMessage } from "./parse-wire-message.ts";
import { readAction } from "./read-action.ts";
import { readInteger } from "./read-integer.ts";
import { readObject } from "./read-object.ts";
import { readString } from "./read-string.ts";

/** Rejects blank identifiers while preserving the original seat or peer ID. */
function readId(value: unknown) {
  const id = readString(value);
  if (id.trim().length === 0) {
    throw new RangeError("Expected a nonempty identifier.");
  }
  return id;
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

/** Checks every index, including holes, without calling methods on the incoming array. */
function readList<T>(value: unknown, read: (item: unknown) => T, min = 0, max = Infinity): T[] {
  if (Array.isArray(value)) {
    const length = readInteger(value.length, min, max);
    const items: T[] = [];
    for (let index = 0; index < length; index++) {
      items.push(read(value[index]));
    }
    return items;
  }
  throw new TypeError("Expected an array.");
}

/** Normalizes the room code and limits the seat list to the advertised capacity. */
function readLobby(value: unknown): LobbySnapshot {
  const lobby = readObject(value);
  const roomCode = normalizeRoomCode(readString(lobby.roomCode));
  if (roomCode === null) {
    throw new RangeError("Invalid room code.");
  }

  const maxSeats = readInteger(lobby.maxSeats, MIN_SEATS, MAX_SEATS);
  const seats = readList(
    lobby.seats,
    (item): LobbySeatInfo => {
      const seat = readObject(item);
      return {
        id: readId(seat.id),
        name: readString(seat.name),
        kind: readChoice(seat.kind, ["human", "bot"]),
        isHost: readBoolean(seat.isHost),
      };
    },
    0,
    maxSeats,
  );

  return {
    roomCode,
    hostPeerId: readId(lobby.hostPeerId),
    status: readChoice(lobby.status, ["waiting", "playing"]),
    maxSeats,
    seats,
  };
}

function readCard(value: unknown): Card {
  const card = readObject(value);
  return { rank: readChoice(card.rank, RANKS), suit: readChoice(card.suit, SUITS) };
}

function readStreet(value: unknown): Street {
  return readChoice(value, ["preflop", "flop", "turn", "river", "showdown"]);
}

/** Requires visible hole cards to match the seat's reported card count. */
function readSeat(value: unknown): PublicSeatView {
  const seat = readObject(value);
  const holeCardCount = readInteger(seat.holeCardCount, 0, 2);
  return {
    id: readId(seat.id),
    name: readString(seat.name),
    kind: readChoice(seat.kind, ["human", "bot"]),
    stack: readInteger(seat.stack),
    holeCards: readNullable(seat.holeCards, (cards) =>
      readList(cards, readCard, holeCardCount, holeCardCount),
    ),
    holeCardCount,
    streetBet: readInteger(seat.streetBet),
    totalBet: readInteger(seat.totalBet),
    hasFolded: readBoolean(seat.hasFolded),
    isAllIn: readBoolean(seat.isAllIn),
    isSittingOut: readBoolean(seat.isSittingOut),
  };
}

function readSidePot(value: unknown): SidePot {
  const pot = readObject(value);
  return {
    amount: readInteger(pot.amount),
    eligibleSeatIds: readList(pot.eligibleSeatIds, readId, 0, MAX_SEATS),
  };
}

function readLogEntry(value: unknown): ActionLogEntry {
  const entry = readObject(value);
  return {
    street: readStreet(entry.street),
    actorId: readId(entry.actorId),
    actorName: readString(entry.actorName),
    action: readAction(entry.action),
    chipsDelta: readInteger(entry.chipsDelta),
  };
}

/** Preserves ordinary data keys even for seat identifiers like "__proto__". */
function readPayouts(value: unknown): Readonly<Record<SeatId, number>> {
  const entries = Object.entries(readObject(value));
  return Object.fromEntries(
    entries.map(([id, chips]): [SeatId, number] => [readId(id), readInteger(chips)]),
  );
}

function readPotPayout(value: unknown): PotPayout {
  const payout = readObject(value);
  return {
    potIndex: readInteger(payout.potIndex),
    amount: readInteger(payout.amount),
    winners: readList(payout.winners, readId, 0, MAX_SEATS),
    shares: readPayouts(payout.shares),
  };
}

function isCategory(value: string): value is HandCategory {
  return Object.hasOwn(HAND_CATEGORY_SCORE, value);
}

function isFiveCards(cards: readonly Card[]): cards is EvaluatedHand["bestCards"] {
  return cards.length === 5;
}

/** Requires a known hand category and exactly five cards at showdown. */
function readHand(value: unknown): EvaluatedHand {
  const hand = readObject(value);
  const category = readString(hand.category);
  const bestCards = readList(hand.bestCards, readCard, 0, 5);
  if (isCategory(category) && isFiveCards(bestCards)) {
    return {
      category,
      score: readInteger(hand.score),
      bestCards,
      tiebreakers: readList(hand.tiebreakers, (rank) => readInteger(rank, 1, 14), 1, 5),
    };
  }
  throw new RangeError("Invalid evaluated hand.");
}

function readResult(value: unknown): HandResult {
  const result = readObject(value);
  return {
    reason: readChoice(result.reason, ["fold", "showdown"]),
    potAwarded: readInteger(result.potAwarded),
    payouts: readPayouts(result.payouts),
    potBreakdown: readList(result.potBreakdown, readPotPayout),
    winners: readList(result.winners, readId, 0, MAX_SEATS),
    showdowns: readList(result.showdowns, (item) => {
      const summary = readObject(item);
      return { seatId: readId(summary.seatId), hand: readHand(summary.hand) };
    }),
  };
}

/** Copies only the fields visible to the receiving seat. */
function readView(value: unknown): SeatTableView {
  const view = readObject(value);
  const config = readObject(view.config);
  const seats = readList(view.seats, readSeat, MIN_SEATS, MAX_SEATS);
  return {
    viewerSeatId: readNullable(view.viewerSeatId, readId),
    config: {
      startingStack: readInteger(config.startingStack, 1),
      smallBlind: readInteger(config.smallBlind, 1),
      bigBlind: readInteger(config.bigBlind, 1),
    },
    handNumber: readInteger(view.handNumber, 1),
    buttonIndex: readInteger(view.buttonIndex, 0, seats.length - 1),
    smallBlindSeatId: readId(view.smallBlindSeatId),
    bigBlindSeatId: readId(view.bigBlindSeatId),
    street: readStreet(view.street),
    communityCards: readList(view.communityCards, readCard, 0, 5),
    pot: readInteger(view.pot),
    sidePots: readList(view.sidePots, readSidePot),
    currentBet: readInteger(view.currentBet),
    minRaiseIncrement: readInteger(view.minRaiseIncrement, 1),
    actingSeatId: readNullable(view.actingSeatId, readId),
    seats,
    log: readList(view.log, readLogEntry),
    result: readNullable(view.result, readResult),
    matchWinnerId: readNullable(view.matchWinnerId, readId),
  };
}

function readLegalActions(value: unknown): LegalActions {
  const actions = readObject(value);
  return {
    canFold: readBoolean(actions.canFold),
    canCheck: readBoolean(actions.canCheck),
    callAmount: readInteger(actions.callAmount),
    canBet: readBoolean(actions.canBet),
    canRaise: readBoolean(actions.canRaise),
    minBetTo: readInteger(actions.minBetTo),
    maxBetTo: readInteger(actions.maxBetTo),
    canAllIn: readBoolean(actions.canAllIn),
  };
}

/** Decodes only public fields of a host update or returns null for invalid input. */
export function parseHostToClientMessage(raw: unknown): HostToClientMessage | null {
  return parseWireMessage<HostToClientMessage>(raw, (message) => {
    const { type } = message;
    switch (type) {
      case "lobby":
        return { type, lobby: readLobby(message.lobby) };
      case "table-state":
        return {
          type,
          actionSeq: readInteger(message.actionSeq, 0),
          view: readView(message.view),
          legalActions: readLegalActions(message.legalActions),
          statusMessage: Object.hasOwn(message, "statusMessage")
            ? readNullable(message.statusMessage, readString)
            : null,
        };
      case "notice":
        return {
          type,
          code: readChoice(message.code, [
            "room-full",
            "match-in-progress",
            "illegal-action",
            "not-your-turn",
            "host-closed",
          ]),
          message: readString(message.message),
        };
      default:
        return null;
    }
  });
}
