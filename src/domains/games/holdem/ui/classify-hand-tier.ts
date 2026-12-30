// cspell:words preflop
import type { HandHint } from "../types/hand-hint.ts";

/** 패의 강도에 따라 강조 효과를 구분하는 네 단계입니다. */
export type HandVisualTier = 0 | 1 | 2 | 3;

/** 현재 패의 강조 단계와 강도 표시에서 채울 칸 수입니다. */
export interface HandStrengthMeter {
  readonly tier: HandVisualTier;
  readonly pips: 1 | 2 | 3 | 4 | 5;
}

/** 현재 족보와 프리플롭 시작 패 유형으로 화면에 표시할 패의 강도를 정합니다. */
export function classifyHandTier(
  hint: Pick<HandHint, "street" | "currentCategory" | "preflopShape">,
): HandStrengthMeter {
  switch (hint.currentCategory) {
    case "royal-flush":
    case "straight-flush":
    case "four-of-a-kind":
    case "full-house":
      return { tier: 3, pips: 5 };
    case "flush":
    case "straight":
    case "three-of-a-kind":
      return { tier: 2, pips: 4 };
    case "two-pair":
      return { tier: 1, pips: 3 };
    case "one-pair":
      return { tier: 1, pips: 2 };
    case "high-card":
    case null:
      if (
        hint.street === "preflop" &&
        (hint.preflopShape === "pocket-pair" ||
          hint.preflopShape === "suited-connector" ||
          hint.preflopShape === "suited")
      ) {
        return { tier: 1, pips: 2 };
      }

      return { tier: 0, pips: 1 };
  }
}
