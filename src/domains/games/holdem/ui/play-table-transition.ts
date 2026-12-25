import type { HoldemSoundPlayer } from "../audio/holdem-sound-engine.ts";
import type { TableTransition } from "./describe-table-transition.ts";

/** 테이블 전환에 맞춰 효과음을 예약하고 정산음이 있으면 차례 알림을 생략합니다. */
export function playTableTransition(
  sound: HoldemSoundPlayer,
  transition: TableTransition,
  cardStaggerMs: number,
): void {
  if (transition.isNewHand) {
    sound.playShuffle();
    sound.playDeal(2, cardStaggerMs, 120);
  }

  switch (transition.latestAction?.action.type) {
    case "check":
      sound.playCheck();
      break;
    case "fold":
      sound.playFold();
      break;
    case "call":
      sound.playChips("call");
      break;
    case "bet":
    case "raise":
      sound.playChips("bet");
      break;
    case "all-in":
      sound.playChips("all-in");
      break;
  }

  const cardCueDelays = [
    ...transition.revealedHoleCards.flatMap(({ cardDelaysMs }) => cardDelaysMs),
    ...transition.dealtBoardCards.map(({ delayMs }) => delayMs),
  ];

  for (const delayMs of cardCueDelays) {
    sound.playDeal(1, 0, delayMs);
  }

  if (transition.isSettledNow) {
    sound.playShowdown(transition.isViewerWinner, transition.settlementDelayMs);
  } else if (transition.isViewerTurnStart) {
    sound.playTurnCue();
  }
}
