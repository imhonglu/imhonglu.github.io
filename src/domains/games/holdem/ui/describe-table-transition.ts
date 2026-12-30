import type { HoldemPacingProfile } from "../constants/pacing.ts";
import type { ActionLogEntry, PublicSeatView, SeatId, SeatTableView } from "../types/game.ts";

/** 내 좌석에서 본 핸드 정산 결과입니다. 정산 전에는 `null`입니다. */
export type ViewerSettlementOutcome =
  | "match-won"
  | "won"
  | "lost"
  | "eliminated"
  | "folded"
  | "spectating"
  | null;

/** 쇼다운에서 한 좌석의 홀 카드를 뒤집는 일정입니다. */
interface RevealedSeatTiming {
  readonly seatId: SeatId;
  /** 전환 후 각 카드를 뒤집기까지의 대기 시간(ms)을 카드 순서대로 담습니다. */
  readonly cardDelaysMs: readonly number[];
}

/** 새로 공개되는 보드 카드 한 장의 위치와 등장 시점입니다. */
interface DealtCardTiming {
  /** 0부터 시작하는 보드 위치입니다. */
  readonly index: number;
  /** 전환 후 카드를 펼치기까지의 대기 시간(ms)입니다. */
  readonly delayMs: number;
}

/** 테이블의 상태 변화와 그에 따른 화면 연출 및 효과음 재생 일정입니다. */
export interface TableTransition {
  /** 새 핸드로 간주해 기존 연출을 초기화할지 나타냅니다. */
  readonly isNewHand: boolean;
  /** 보는 사람과 핸드가 같고 보드와 행동 기록이 이어지는지 나타냅니다. */
  readonly isSameHand: boolean;
  /** 새로 뒤집을 홀 카드를 현재 좌석 순서대로 담습니다. */
  readonly revealedHoleCards: readonly RevealedSeatTiming[];
  /** 한 장을 뒤집는 시간(ms)입니다. 뒤집을 카드가 없으면 0입니다. */
  readonly revealDurationMs: number;
  /** 새 보드 카드를 공개 순서대로 담습니다. */
  readonly dealtBoardCards: readonly DealtCardTiming[];
  /** 같은 핸드에서 여러 스트리트가 한꺼번에 공개됐는지 나타냅니다. */
  readonly isAllInRunout: boolean;
  /** 전환 시작부터 승리 카드 강조와 정산음 재생까지의 시간(ms)입니다. */
  readonly settlementDelayMs: number;
  /** 같은 핸드에 추가된 마지막 행동입니다. 새 행동이 없으면 `null`입니다. */
  readonly latestAction: ActionLogEntry | null;
  /** 현재 스트리트에서 각 좌석이 마지막으로 한 행동입니다. 정산 후에는 비웁니다. */
  readonly seatLastActions: Readonly<Record<SeatId, ActionLogEntry>>;
  /** 팟 금액이 바뀌었는지 나타냅니다. */
  readonly hasPotChanged: boolean;
  /** 두 화면에 모두 있는 좌석 중 스택이 바뀐 좌석의 ID를 현재 순서대로 담습니다. */
  readonly changedStackSeatIds: readonly SeatId[];
  /** 내 차례가 막 시작됐는지 나타냅니다. */
  readonly isViewerTurnStart: boolean;
  /** 이번 핸드의 결과가 처음 공개됐는지 나타냅니다. */
  readonly isSettledNow: boolean;
  /** 내가 팟을 하나 이상 따냈는지 나타냅니다. */
  readonly isViewerWinner: boolean;
  /** 내 좌석의 승패와 탈락, 폴드, 관전 여부를 구분합니다. */
  readonly viewerOutcome: ViewerSettlementOutcome;
}

function isViewerTurn(view: SeatTableView): boolean {
  return (
    view.result === null && view.viewerSeatId !== null && view.actingSeatId === view.viewerSeatId
  );
}

/** 이번 핸드에서 탈락한 참가자와 이미 탈락해 관전 중인 좌석을 구분합니다. */
function getViewerOutcome(
  current: SeatTableView,
  previousSeats: ReadonlyMap<SeatId, PublicSeatView>,
): ViewerSettlementOutcome {
  const { result, viewerSeatId } = current;
  if (result === null) {
    return null;
  }
  if (viewerSeatId === null) {
    return "spectating";
  }
  if (result.winners.includes(viewerSeatId)) {
    return current.matchWinnerId === viewerSeatId ? "match-won" : "won";
  }

  const viewerSeat = current.seats.find((seat) => seat.id === viewerSeatId);
  if (
    viewerSeat === undefined ||
    viewerSeat.holeCardCount === 0 ||
    (viewerSeat.isSittingOut &&
      (previousSeats.get(viewerSeatId)?.isSittingOut ||
        (viewerSeat.totalBet === 0 && !viewerSeat.hasFolded)))
  ) {
    return "spectating";
  }
  if (viewerSeat.hasFolded) {
    return "folded";
  }

  return viewerSeat.stack === 0 ? "eliminated" : "lost";
}

/** 새 행동이 없는 화면 갱신에서도 현재 스트리트의 좌석별 행동을 유지합니다. */
function getSeatLastActions(current: SeatTableView): Readonly<Record<SeatId, ActionLogEntry>> {
  if (current.result !== null) {
    return {};
  }

  const actions = new Map<SeatId, ActionLogEntry>();
  for (let index = current.log.length - 1; index >= 0; index--) {
    const entry = current.log[index];
    if (entry?.street === current.street && !actions.has(entry.actorId)) {
      actions.set(entry.actorId, entry);
    }
  }

  return Object.fromEntries(actions);
}

/** 테이블 전환 시 이전 상태를 비교할지, 모션을 줄일지 지정합니다. */
export interface DescribeTableTransitionOptions {
  /** `true`일 때만 핸드 번호와 관계없이 이전 화면을 무시하고 새 핸드로 처리합니다. */
  readonly isNewHandForced?: boolean;
  /** 공개할 카드를 즉시 표시하고 승리 강조와 정산음도 지연 없이 시작합니다. */
  readonly isReducedMotion?: boolean;
}

/** 테이블의 이전 상태와 현재 상태를 비교해 새 행동과 카드 공개 및 정산 시점을 구합니다. */
export function describeTableTransition(
  previousView: SeatTableView | null,
  current: SeatTableView,
  profile: HoldemPacingProfile,
  options?: DescribeTableTransitionOptions,
): TableTransition {
  const previous = options?.isNewHandForced === true ? null : previousView;
  const isReducedMotion = options?.isReducedMotion === true;
  const boardCount = current.communityCards.length;
  const isSameHand =
    previous !== null &&
    previous.handNumber === current.handNumber &&
    previous.viewerSeatId === current.viewerSeatId &&
    current.log.length >= previous.log.length &&
    boardCount >= previous.communityCards.length;
  const prevBoardCount = isSameHand ? previous.communityCards.length : 0;
  const isAllInRunout =
    isSameHand &&
    ((prevBoardCount === 0 && boardCount > 3) || (prevBoardCount === 3 && boardCount === 5));

  const previousSeats = new Map(previous?.seats.map((seat) => [seat.id, seat]));
  const changedStackSeatIds: SeatId[] = [];

  for (const seat of current.seats) {
    const prior = previousSeats.get(seat.id);

    if (prior !== undefined && prior.stack !== seat.stack) {
      changedStackSeatIds.push(seat.id);
    }
  }

  const revealedHoleCards: RevealedSeatTiming[] = [];
  let lastRevealDelayMs = 0;

  if (isSameHand && !isReducedMotion && current.result?.reason === "showdown") {
    for (const seat of current.seats) {
      if (
        seat.id === current.viewerSeatId ||
        previousSeats.get(seat.id)?.holeCards !== null ||
        seat.holeCards === null ||
        seat.holeCards.length === 0
      ) {
        continue;
      }

      const baseDelayMs = revealedHoleCards.length * profile.revealSeatStaggerMs;
      const cardDelaysMs: number[] = [];

      for (let index = 0; index < seat.holeCards.length; index++) {
        lastRevealDelayMs = baseDelayMs + index * profile.revealCardStaggerMs;
        cardDelaysMs.push(lastRevealDelayMs);
      }

      revealedHoleCards.push({ seatId: seat.id, cardDelaysMs });
    }
  }

  const hasReveals = revealedHoleCards.length > 0;
  const revealDurationMs = hasReveals ? profile.revealDurationMs : 0;
  const lastRevealEndMs = lastRevealDelayMs + revealDurationMs;
  const boardOffsetMs = hasReveals ? lastRevealEndMs + profile.cardStaggerMs : 0;
  const dealtBoardCards: DealtCardTiming[] = [];
  let streetStartMs = 0;

  for (let index = prevBoardCount; index < boardCount; index++) {
    if (index >= 3 && index > prevBoardCount) {
      streetStartMs += profile.runoutStreetMs;
    }

    const delayMs =
      index < 3 && prevBoardCount === 0 ? index * profile.cardStaggerMs : streetStartMs;

    dealtBoardCards.push({ index, delayMs: isReducedMotion ? 0 : boardOffsetMs + delayMs });
  }

  const isSettledNow =
    current.result !== null &&
    (previous === null || previous.result === null || previous.handNumber !== current.handNumber);
  const lastCueMs = dealtBoardCards.at(-1)?.delayMs ?? (hasReveals ? lastRevealEndMs : null);
  const settlementDelayMs =
    isSettledNow && !isReducedMotion && lastCueMs !== null ? lastCueMs + profile.settleLeadMs : 0;
  const viewerOutcome = getViewerOutcome(current, previousSeats);

  return {
    isNewHand: isSameHand === false,
    isSameHand,
    revealedHoleCards,
    revealDurationMs,
    dealtBoardCards,
    isAllInRunout,
    settlementDelayMs,
    latestAction:
      isSameHand && current.log.length > previous.log.length ? (current.log.at(-1) ?? null) : null,
    seatLastActions: getSeatLastActions(current),
    hasPotChanged: previous !== null && previous.pot !== current.pot,
    changedStackSeatIds,
    isViewerTurnStart:
      isViewerTurn(current) && (isSameHand === false || isViewerTurn(previous) === false),
    isSettledNow,
    isViewerWinner: viewerOutcome === "match-won" || viewerOutcome === "won",
    viewerOutcome,
  };
}
