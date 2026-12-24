import type { HoldemPacingProfile } from "../constants/pacing.ts";
import type { ActionLogEntry, SeatId, SeatTableView } from "../types/game.ts";

/** Flip schedule for one opponent seat whose hole cards just turned face up. */
interface RevealedSeatTiming {
  readonly seatId: SeatId;
  /** Start delay in milliseconds for each revealed hole card in slot order. */
  readonly cardDelaysMs: readonly number[];
}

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
  /** Opponents revealing their hole cards at showdown, in current table order. */
  readonly revealedHoleCards: readonly RevealedSeatTiming[];
  /** Duration in milliseconds of each flip, or zero when no cards flip. */
  readonly revealDurationMs: number;
  /** New community cards in reveal order. */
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

  const changedStackSeatIds: SeatId[] = [];
  const revealedHoleCards: RevealedSeatTiming[] = [];
  if (previous !== null) {
    for (const seat of current.seats) {
      const prior = previous.seats.find(({ id }) => id === seat.id);
      if (prior === undefined) {
        continue;
      }
      if (prior.stack !== seat.stack) {
        changedStackSeatIds.push(seat.id);
      }
      if (
        isSameHand &&
        current.result?.reason === "showdown" &&
        seat.id !== current.viewerSeatId &&
        prior.holeCards === null &&
        seat.holeCards !== null &&
        seat.holeCards.length > 0
      ) {
        const baseDelayMs = revealedHoleCards.length * profile.revealSeatStaggerMs;
        const cardDelaysMs = seat.holeCards.map(
          (_, index) => baseDelayMs + index * profile.revealCardStaggerMs,
        );
        revealedHoleCards.push({ seatId: seat.id, cardDelaysMs });
      }
    }
  }

  const hasReveals = revealedHoleCards.length > 0;
  const revealDurationMs = hasReveals ? profile.revealDurationMs : 0;
  const lastRevealDelayMs = hasReveals
    ? Math.max(...revealedHoleCards.flatMap(({ cardDelaysMs }) => cardDelaysMs))
    : null;
  const lastRevealEndMs = lastRevealDelayMs === null ? 0 : lastRevealDelayMs + revealDurationMs;
  const boardOffsetMs = hasReveals ? lastRevealEndMs + profile.cardStaggerMs : 0;
  const dealtBoardCards: DealtCardTiming[] = [];
  let streetStartMs = 0;
  for (let index = prevBoardCount; index < boardCount; index++) {
    if (index >= 3 && index > prevBoardCount) {
      streetStartMs += profile.runoutStreetMs;
    }
    const delayMs =
      index < 3 && prevBoardCount === 0 ? index * profile.cardStaggerMs : streetStartMs;
    dealtBoardCards.push({ index, delayMs: boardOffsetMs + delayMs });
  }

  const isSettledNow =
    current.result !== null &&
    (previous === null || previous.result === null || previous.handNumber !== current.handNumber);
  const lastCueMs = dealtBoardCards.at(-1)?.delayMs ?? (hasReveals ? lastRevealEndMs : null);

  return {
    isNewHand: isSameHand === false,
    isSameHand,
    revealedHoleCards,
    revealDurationMs,
    dealtBoardCards,
    isAllInRunout,
    settlementDelayMs: isSettledNow && lastCueMs !== null ? lastCueMs + profile.settleLeadMs : 0,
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
