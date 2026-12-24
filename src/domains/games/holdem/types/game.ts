// cspell:words preflop
import type { Card } from "./card.ts";
import type { EvaluatedHand } from "./hand-rank.ts";

/** 좌석의 위치나 조작 주체가 바뀌어도 유지되는 좌석 식별자입니다. */
export type SeatId = string;

/** 로컬 또는 멀티플레이 경기에서 사람과 봇 중 누가 좌석을 조작하는지 나타냅니다. */
export type SeatKind = "human" | "bot";

/** 현재 베팅 라운드나 쇼다운 단계를 나타냅니다. */
export type Street = "preflop" | "flop" | "turn" | "river" | "showdown";

/**
 * 각 좌석이 자기 차례에 선택하는 액션을 나타냅니다.
 *
 * @remarks
 * `bet`과 `raise`에서 `amount`는 이번 라운드에 이미 건 칩을 포함한 목표 베팅 총액(`betTo`)입니다.
 * 해당 좌석은 보유한 칩 중 `amount - streetBet`개를 추가로 겁니다.
 */
export type PlayerAction =
  | { readonly type: "fold" }
  | { readonly type: "check" }
  | { readonly type: "call" }
  | { readonly type: "bet"; readonly amount: number }
  | { readonly type: "raise"; readonly amount: number }
  | { readonly type: "all-in" };

/** 선택할 수 있는 액션, 콜에 필요한 추가 칩 수, 이번 라운드의 베팅 총액 범위를 나타냅니다. */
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

/** 경기에 참가할 좌석을 설정하며 시작 칩 수를 따로 지정할 수 있습니다. */
export interface SeatSetup {
  readonly id: SeatId;
  readonly name: string;
  readonly kind: SeatKind;
  readonly stack?: number;
}

/** 이번 핸드에서 해당 좌석의 손패와 남은 칩 수, 베팅액을 나타냅니다. */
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
  /** 이번 라운드에서 해당 좌석이 마지막으로 행동했을 때의 테이블 베팅액이며, 아직 행동하지 않았으면 `null`입니다. */
  readonly actedAtBet: number | null;
  readonly isSittingOut: boolean;
}

/** 메인 팟이나 사이드 팟의 칩 수와 해당 칩을 받을 자격이 있는 좌석을 나타냅니다. */
export interface SidePot {
  readonly amount: number;
  readonly eligibleSeatIds: readonly SeatId[];
}

/** 팟 하나의 정산 결과를 나타내며 메인 팟의 인덱스는 0입니다. */
export interface PotPayout {
  readonly potIndex: number;
  readonly amount: number;
  readonly winners: readonly SeatId[];
  readonly shares: Readonly<Record<SeatId, number>>;
}

/** 쇼다운에서 해당 좌석이 완성한 가장 강한 패를 나타냅니다. */
interface ShowdownSeatSummary {
  readonly seatId: SeatId;
  readonly hand: EvaluatedHand;
}

/** 핸드가 끝나면 상대가 콜하지 않은 칩을 제외하고 모든 팟을 정산한 결과를 나타냅니다. */
export interface HandResult {
  readonly reason: "fold" | "showdown";
  readonly potAwarded: number;
  readonly payouts: Readonly<Record<SeatId, number>>;
  readonly potBreakdown: readonly PotPayout[];
  readonly winners: readonly SeatId[];
  readonly showdowns: readonly ShowdownSeatSummary[];
}

/** 선택한 액션과 그에 따른 칩 수 변화를 기록합니다. */
export interface ActionLogEntry {
  readonly street: Street;
  readonly actorId: SeatId;
  readonly actorName: string;
  readonly action: PlayerAction;
  readonly chipsDelta: number;
}

/** 좌석별 시작 칩 수와 경기의 블라인드 금액을 설정합니다. */
export interface MatchConfig {
  readonly startingStack: number;
  readonly smallBlind: number;
  readonly bigBlind: number;
}

/** 테이블 순서대로 좌석 2~6개를 관리하는 게임 엔진의 비공개 상태를 나타냅니다. */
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

/** 각자 볼 수 있는 좌석 정보를 나타내며 숨긴 카드는 null로 표시합니다. */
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

/** 덱을 제외하고 플레이어나 관전자가 볼 수 있는 테이블 정보를 나타냅니다. */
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
