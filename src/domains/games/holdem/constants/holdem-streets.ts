// cspell:words preflop
import type { Street } from "../types/game.ts";

/** 홀덤 한 핸드의 진행 순서에 따른 스트리트 목록입니다. */
export const HOLDEM_STREETS = [
  "preflop",
  "flop",
  "turn",
  "river",
  "showdown",
] as const satisfies readonly Street[];
