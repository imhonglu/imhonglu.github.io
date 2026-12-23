import type { HoldemPacingProfile } from "../constants/pacing.ts";
import type { ActionLogEntry, SeatId, SeatTableView } from "../types/game.ts";

/** Reveal time for one newly visible community card. */
interface DealtCardTiming {
  /** Zero-based position on the board. */
  readonly index: number;
  /** Milliseconds from the start of this transition. */
  readonly delayMs: number;
}

/** Visual and audio cues derived from consecutive table views. */
export interface TableTransition {
  /** Whether to reset the presentation for a fresh hand or viewer. */
  readonly isNewHand: boolean;
  /** Whether the viewer, hand and history are continuous. */
  readonly isSameHand: boolean;
  /** New cards in reveal order. */
  readonly dealtBoardCards: readonly DealtCardTiming[];
  /** Whether a single update revealed multiple streets in the same hand. */
  readonly isAllInRunout: boolean;
  /** Milliseconds before highlighting the result and playing its cue. */
  readonly settlementDelayMs: number;
  /** Last decision appended during this hand, if present. */
  readonly latestAction: ActionLogEntry | null;
  /** Whether the pot differs from the previous view. */
  readonly potChanged: boolean;
  /** Seats present in both views whose stacks changed, in current table order. */
  readonly changedStackSeatIds: readonly SeatId[];
  /** Whether the viewer just gained the right to act. */
  readonly isViewerTurnStart: boolean;
  /** Whether this hand's result just became visible. */
  readonly isSettledNow: boolean;
  /** Whether the current viewer won at least one pot. */
  readonly isViewerWinner: boolean;
}

function isViewerTurn(view: SeatTableView): boolean {
  return (
    view.result === null && view.viewerSeatId !== null && view.actingSeatId === view.viewerSeatId
  );
}

/** Controls continuity between consecutive table views. */
export interface DescribeTableTransitionOptions {
  /** Ignore the previous match even when the first hand has identical metadata. */
  readonly forceNewHand?: boolean;
}

/** Compares public snapshots without replaying actions from a different hand or viewer. */
export function describeTableTransition(
  previousView: SeatTableView | null,
  current: SeatTableView,
  profile: HoldemPacingProfile,
  options?: DescribeTableTransitionOptions,
): TableTransition {
  const previous = options?.forceNewHand === true ? null : previousView;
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

  const dealtBoardCards: DealtCardTiming[] = [];
  let streetStartMs = 0;
  for (let index = prevBoardCount; index < boardCount; index++) {
    if (index >= 3 && index > prevBoardCount) {
      streetStartMs += profile.runoutStreetMs;
    }
    const delayMs =
      index < 3 && prevBoardCount === 0 ? index * profile.cardStaggerMs : streetStartMs;
    dealtBoardCards.push({ index, delayMs });
  }

  const isSettledNow =
    current.result !== null &&
    (previous === null || previous.result === null || previous.handNumber !== current.handNumber);
  const lastCard = dealtBoardCards.at(-1);
  const changedStackSeatIds: SeatId[] = [];
  if (previous !== null) {
    for (const seat of current.seats) {
      const prior = previous.seats.find(({ id }) => id === seat.id);
      if (prior !== undefined && prior.stack !== seat.stack) {
        changedStackSeatIds.push(seat.id);
      }
    }
  }

  return {
    isNewHand: isSameHand === false,
    isSameHand,
    dealtBoardCards,
    isAllInRunout,
    settlementDelayMs:
      isSettledNow && lastCard !== undefined ? lastCard.delayMs + profile.settleLeadMs : 0,
    latestAction:
      isSameHand && current.log.length > previous.log.length ? (current.log.at(-1) ?? null) : null,
    potChanged: previous !== null && previous.pot !== current.pot,
    changedStackSeatIds,
    isViewerTurnStart:
      isViewerTurn(current) && (isSameHand === false || isViewerTurn(previous) === false),
    isSettledNow,
    isViewerWinner:
      current.result !== null &&
      current.viewerSeatId !== null &&
      current.result.winners.includes(current.viewerSeatId),
  };
}
