import type { HoldemLocale } from "./holdem-label-types.ts";

/** 규칙 가이드와 용어 사전에서 함께 쓰는 콜 설명입니다. */
export const CALL_SUMMARY = {
  en: "Match the current bet, or put in all remaining chips if short, to stay in the hand.",
  ko: "현재 최고 베팅액에 맞추거나 남은 칩을 모두 걸어 이번 판을 이어갑니다.",
} satisfies Record<HoldemLocale, string>;
