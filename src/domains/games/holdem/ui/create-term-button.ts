import type { HoldemTermKey } from "../types/holdem-term-key.ts";
import { createElement } from "./create-element.ts";

/** 설명을 열 수 있는 용어를 점선 밑줄과 도움말 커서로 표시합니다. */
export const HOLDEM_TERM_STYLE =
  "cursor-help underline decoration-ink-muted/60 decoration-dotted underline-offset-[2px]";

/** 용어 설명이 닫힌 상태로 시작하는 버튼을 만듭니다.
 *
 * @param testId - `holdem-` 접두사를 제외한 테스트 ID입니다. 생략하면 속성을 추가하지 않습니다.
 */
export function createTermButton(
  key: HoldemTermKey,
  className: string,
  text = "",
  testId?: string,
): HTMLButtonElement {
  const button = createElement("button", className, text, testId);
  button.type = "button";
  button.dataset.term = key;
  button.setAttribute("aria-expanded", "false");

  return button;
}
