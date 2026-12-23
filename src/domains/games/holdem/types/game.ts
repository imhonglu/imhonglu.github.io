// cspell:words preflop
import type { Card } from "./card.ts";
import type { EvaluatedHand } from "./hand-rank.ts";

/** Stable seat identifier independent of position and controller. */
export type SeatId = string;

/** Who controls a seat in a local or multiplayer match. */
export type SeatKind = "human" | "bot";

/** The current betting round or showdown. */
export type Street = "preflop" | "flop" | "turn" | "river" | "showdown";

/**
 * A seat's decision on its turn.
 *
 * For both `bet` and `raise`, `amount` is the target total commitment for
 * this street (`betTo`), including chips already committed. The seat adds
 * `amount - streetBet` chips from its stack.
 */
export type PlayerAction =
  | { readonly type: "fold" }
  | { readonly type: "check" }
  | { readonly type: "call" }
  | { readonly type: "bet"; readonly amount: number }
  | { readonly type: "raise"; readonly amount: number }
  | { readonly type: "all-in" };

/** Available actions, additional chips to call and limits on street totals. */
export interface LegalActions {
  readonly canFold: boolean;
  readonly canCheck: boolean;
  readonly callAmount: number;
  readonly canBet: boolean;
  readonly canRaise: boolean;
  readonly minBetTo: number;
  readonly maxBetTo: number;
  readonly canAllIn: boolean;
}

/** A seat joining the match, optionally overriding the starting stack. */
export interface SeatSetup {
  readonly id: SeatId;
  readonly name: string;
  readonly kind: SeatKind;
  readonly stack?: number;
}

/** A seat's private cards, remaining chips and commitments for this hand. */
export interface SeatState {
  readonly id: SeatId;
  readonly name: string;
  readonly kind: SeatKind;
  readonly stack: number;
  readonly holeCards: readonly Card[];
  readonly streetBet: number;
  readonly totalBet: number;
  readonly hasFolded: boolean;
  readonly isAllIn: boolean;
  readonly hasActed: boolean;
  /** Table bet when this seat last acted on this street, or `null` if it has yet to act. */
  readonly actedAtBet: number | null;
  readonly isSittingOut: boolean;
}

/** Chips in the main pot or a side pot and the seats that can win them. */
export interface SidePot {
  readonly amount: number;
  readonly eligibleSeatIds: readonly SeatId[];
}

/** Settlement of one pot, indexed from the main pot at zero. */
export interface PotPayout {
  readonly potIndex: number;
  readonly amount: number;
  readonly winners: readonly SeatId[];
  readonly shares: Readonly<Record<SeatId, number>>;
}

/** A seat's best hand at showdown. */
interface ShowdownSeatSummary {
  readonly seatId: SeatId;
  readonly hand: EvaluatedHand;
}

/** Settlement of a completed hand across all pots, excluding uncalled chips. */
export interface HandResult {
  readonly reason: "fold" | "showdown";
  readonly potAwarded: number;
  readonly payouts: Readonly<Record<SeatId, number>>;
  readonly potBreakdown: readonly PotPayout[];
  readonly winners: readonly SeatId[];
  readonly showdowns: readonly ShowdownSeatSummary[];
}

/** A recorded decision and the chip change it caused. */
export interface ActionLogEntry {
  readonly street: Street;
  readonly actorId: SeatId;
  readonly actorName: string;
  readonly action: PlayerAction;
  readonly chipsDelta: number;
}

/** Starting chips per seat and blind amounts for the match. */
export interface MatchConfig {
  readonly startingStack: number;
  readonly smallBlind: number;
  readonly bigBlind: number;
}

/** Private engine state for two to six seats in table order. */
export interface GameState {
  readonly config: MatchConfig;
  readonly handNumber: number;
  readonly buttonIndex: number;
  readonly smallBlindSeatId: SeatId;
  readonly bigBlindSeatId: SeatId;
  readonly street: Street;
  readonly deck: readonly Card[];
  readonly communityCards: readonly Card[];
  readonly pot: number;
  readonly currentBet: number;
  readonly minRaiseIncrement: number;
  readonly actingSeatId: SeatId | null;
  readonly seats: readonly SeatState[];
  readonly log: readonly ActionLogEntry[];
  readonly result: HandResult | null;
  readonly matchWinnerId: SeatId | null;
}

/** Seat information for one viewer, with null in place of hidden cards. */
export interface PublicSeatView {
  readonly id: SeatId;
  readonly name: string;
  readonly kind: SeatKind;
  readonly stack: number;
  readonly holeCards: readonly Card[] | null;
  readonly holeCardCount: number;
  readonly streetBet: number;
  readonly totalBet: number;
  readonly hasFolded: boolean;
  readonly isAllIn: boolean;
  readonly isSittingOut: boolean;
}

/** Table information visible to a player or spectator, excluding the deck. */
export interface SeatTableView {
  readonly viewerSeatId: SeatId | null;
  readonly config: MatchConfig;
  readonly handNumber: number;
  readonly buttonIndex: number;
  readonly smallBlindSeatId: SeatId;
  readonly bigBlindSeatId: SeatId;
  readonly street: Street;
  readonly communityCards: readonly Card[];
  readonly pot: number;
  readonly sidePots: readonly SidePot[];
  readonly currentBet: number;
  readonly minRaiseIncrement: number;
  readonly actingSeatId: SeatId | null;
  readonly seats: readonly PublicSeatView[];
  readonly log: readonly ActionLogEntry[];
  readonly result: HandResult | null;
  readonly matchWinnerId: SeatId | null;
}
