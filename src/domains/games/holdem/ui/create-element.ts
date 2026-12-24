/** 일반 텍스트로 홀덤 UI 요소를 만들고 필요하면 테이블 전용 테스트 ID를 지정합니다. */
export function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = "",
  testId?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;

  if (testId !== undefined) {
    node.dataset.testid = `holdem-${testId}`;
  }

  return node;
}
