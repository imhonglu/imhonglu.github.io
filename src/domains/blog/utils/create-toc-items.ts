import type { MarkdownHeading } from "astro";

/** 본문 제목과 하위 항목을 담는 목차 항목입니다. */
export interface TocItem extends MarkdownHeading {
  children: TocItem[];
}

/** 본문 제목의 단계에 따라 계층형 목차를 만듭니다. */
export function createTocItems(
  headings: MarkdownHeading[],
  options?: {
    minLevel?: number;
    maxLevel?: number;
  },
): TocItem[] {
  const tocItems: TocItem[] = [];
  const minLevel = options?.minLevel ?? 2;
  const maxLevel = options?.maxLevel ?? 3;

  let stack: TocItem[] = [];

  for (const heading of headings) {
    const tocItem = { ...heading, children: [] };

    while (stack.length > 0 && stack[stack.length - 1].depth >= tocItem.depth) {
      stack.pop();
    }

    if (tocItem.depth <= minLevel) {
      tocItems.push(tocItem);
      stack = [tocItem];
    } else if (stack.length > 0 && tocItem.depth <= maxLevel) {
      stack[stack.length - 1].children.push(tocItem);
      stack.push(tocItem);
    }
  }

  return tocItems;
}
