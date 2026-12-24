// cspell:words preflop
import type { HandHint } from "../types/hand-hint.ts";
import type { HoldemTermKey } from "../types/holdem-term-key.ts";

/** 프리플롭에서는 시작 패의 유형을 족보보다 우선하며, 조회할 용어가 없으면 `null`을 반환합니다. */
export function getHandTermKey(
  hint: Pick<HandHint, "street" | "preflopShape" | "currentCategory">,
): HoldemTermKey | null {
  if (hint.street === "preflop" && hint.preflopShape !== null) {
    return `shape:${hint.preflopShape}`;
  }

  if (hint.currentCategory !== null) {
    return `category:${hint.currentCategory}`;
  }

  return null;
}
