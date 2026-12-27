import { createElement } from "./create-element.ts";

/** 홀덤 버튼의 표시 내용과 클릭 처리 조건입니다. */
export interface CreateHoldemButtonOptions {
  readonly className: string;
  readonly label: string;
  /** `holdem-` 접두사를 제외한 테스트 ID입니다. */
  readonly testId?: string;
  readonly onClick: () => void;
  /** 중단하면 클릭 리스너를 해제합니다. */
  readonly signal?: AbortSignal;
}

/** 폼을 제출하지 않는 홀덤 버튼을 만들고 클릭 동작을 연결합니다. */
export function createHoldemButton({
  className,
  label,
  testId,
  onClick,
  signal,
}: CreateHoldemButtonOptions) {
  const button = createElement("button", className, label, testId);
  button.type = "button";
  button.addEventListener("click", () => onClick(), { signal });

  return button;
}
