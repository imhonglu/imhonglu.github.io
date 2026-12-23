// cspell:words preflop
import type { PlayerAction, Street } from "../types/game.ts";
import type { HandCategory } from "../types/hand-rank.ts";

/** Languages supported by the table. */
type HoldemLocale = "ko" | "en";

/** Table copy shared by local and multiplayer games. */
export interface HoldemLabels {
  readonly locale: HoldemLocale;
  readonly categories: Readonly<Record<HandCategory, string>>;
  readonly streets: Readonly<Record<Street, string>>;
  readonly actions: Readonly<Record<PlayerAction["type"], string>>;
  readonly seats: Readonly<Record<2 | 4 | 6, string>>;
  readonly dealer: string;
  readonly smallBlind: string;
  readonly bigBlind: string;
  readonly seatCount: string;
  readonly newMatch: string;
  readonly nextHand: string;
  readonly hand: string;
  readonly blinds: string;
  readonly stack: string;
  readonly pot: string;
  readonly mainPot: string;
  readonly sidePot: string;
  readonly halfPot: string;
  readonly max: string;
  readonly raiseTo: string;
  readonly folded: string;
  readonly sittingOut: string;
  readonly winner: string;
  readonly splitPot: string;
  readonly matchOver: string;
  readonly yourTurn: string;
  readonly toAct: string;
  readonly log: string;
  readonly emptyLog: string;
  readonly shortcuts: string;
}

const controls = {
  seats: { 2: "2P", 4: "4P", 6: "6P" },
  dealer: "D",
  smallBlind: "SB",
  bigBlind: "BB",
  halfPot: "1/2",
  max: "Max",
};

const labels = {
  en: {
    ...controls,
    locale: "en",
    categories: {
      "high-card": "High Card",
      "one-pair": "One Pair",
      "two-pair": "Two Pair",
      "three-of-a-kind": "Three of a Kind",
      straight: "Straight",
      flush: "Flush",
      "full-house": "Full House",
      "four-of-a-kind": "Four of a Kind",
      "straight-flush": "Straight Flush",
      "royal-flush": "Royal Flush",
    },
    streets: {
      preflop: "Preflop",
      flop: "Flop",
      turn: "Turn",
      river: "River",
      showdown: "Showdown",
    },
    actions: {
      fold: "Fold",
      check: "Check",
      call: "Call",
      bet: "Bet",
      raise: "Raise",
      "all-in": "All-in",
    },
    seatCount: "Players",
    newMatch: "New Match",
    nextHand: "Next Hand",
    hand: "Hand",
    blinds: "Blinds",
    stack: "Stack",
    pot: "Pot",
    mainPot: "Main pot",
    sidePot: "Side pot",
    raiseTo: "Raise to",
    folded: "Folded",
    sittingOut: "Out",
    winner: "Winner",
    splitPot: "Split pot",
    matchOver: "Match over",
    yourTurn: "Your turn",
    toAct: "To act",
    log: "Action log",
    emptyLog: "No actions yet.",
    shortcuts: "F Fold / C Check or call / R Bet or raise / N or Enter Next hand",
  },
  ko: {
    ...controls,
    locale: "ko",
    categories: {
      "high-card": "하이 카드",
      "one-pair": "원 페어",
      "two-pair": "투 페어",
      "three-of-a-kind": "트리플",
      straight: "스트레이트",
      flush: "플러시",
      "full-house": "풀 하우스",
      "four-of-a-kind": "포카드",
      "straight-flush": "스트레이트 플러시",
      "royal-flush": "로열 플러시",
    },
    streets: {
      preflop: "프리플롭",
      flop: "플롭",
      turn: "턴",
      river: "리버",
      showdown: "쇼다운",
    },
    actions: {
      fold: "폴드",
      check: "체크",
      call: "콜",
      bet: "베팅",
      raise: "레이즈",
      "all-in": "올인",
    },
    seatCount: "참가 인원",
    newMatch: "새 매치",
    nextHand: "다음 핸드",
    hand: "핸드",
    blinds: "블라인드",
    stack: "스택",
    pot: "팟",
    mainPot: "메인 팟",
    sidePot: "사이드 팟",
    raiseTo: "레이즈",
    folded: "폴드",
    sittingOut: "자리 비움",
    winner: "승리",
    splitPot: "스플릿 팟",
    matchOver: "매치 종료",
    yourTurn: "내 차례",
    toAct: "차례",
    log: "액션 기록",
    emptyLog: "아직 액션이 없습니다.",
    shortcuts: "F 폴드 / C 체크 또는 콜 / R 베팅 또는 레이즈 / N 또는 Enter 다음 핸드",
  },
} satisfies Record<HoldemLocale, HoldemLabels>;

/** Returns English copy for missing or unsupported locales. */
export function getHoldemLabels(locale?: string): HoldemLabels {
  return locale === "ko" ? labels.ko : labels.en;
}
