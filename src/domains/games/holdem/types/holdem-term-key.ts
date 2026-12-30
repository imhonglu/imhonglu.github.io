// cspell:words preflop
import type { Street } from "../constants/holdem-streets.ts";
import type { PlayerAction } from "./game.ts";
import type { PreflopShape } from "./hand-hint.ts";
import type { HandCategory } from "./hand-rank.ts";

/** 테이블 툴팁과 용어 사전에서 공용으로 조회하는 용어 키입니다. */
export type HoldemTermKey =
  | `street:${Street}`
  | `category:${HandCategory}`
  | `shape:${PreflopShape}`
  | `action:${PlayerAction["type"]}`
  | "table:pot"
  | "table:main-pot"
  | "table:side-pot"
  | "table:blinds"
  | "table:dealer"
  | "table:small-blind"
  | "table:big-blind"
  | "table:outs"
  | "table:unseen"
  | "table:remaining-suits";
