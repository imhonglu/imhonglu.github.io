import { ENGLISH_HOLDEM_LABELS } from "./labels/english-holdem-labels.ts";
import type { HoldemLabels } from "./labels/holdem-label-types.ts";
import { KOREAN_HOLDEM_LABELS } from "./labels/korean-holdem-labels.ts";

export type * from "./labels/holdem-label-types.ts";

/** `ko`를 지정하면 한국어 문구를, 그 외에는 영어 문구를 반환합니다. */
export function getHoldemLabels(locale?: string): HoldemLabels {
  return locale === "ko" ? KOREAN_HOLDEM_LABELS : ENGLISH_HOLDEM_LABELS;
}
