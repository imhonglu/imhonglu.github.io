/** Creates a Hold'em UI element with plain text and an optional table-scoped test ID. */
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
