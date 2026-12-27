/** 문서 순서대로 측정한 제목 위치와 뷰포트의 스크롤 정보입니다. 단위는 CSS 픽셀입니다. */
interface ResolveActiveTocIndexInput {
  headings: readonly { top: number; scrollMarginTop: number }[];
  /** 본문을 가리는 고정 목차의 높이입니다. 데스크톱에서는 0입니다. */
  summaryHeight: number;
  scrollY: number;
  scrollHeight: number;
  viewportHeight: number;
}

/**
 * 기준선을 지난 마지막 제목의 목차 인덱스를 구합니다.
 * 첫 제목에 도달하기 전에는 첫 항목을, 문서 끝까지 스크롤하면 마지막 항목을 선택합니다.
 *
 * @returns 제목이 없으면 -1을 반환합니다.
 */
export function resolveActiveTocIndex({
  headings,
  summaryHeight,
  scrollY,
  scrollHeight,
  viewportHeight,
}: ResolveActiveTocIndexInput) {
  if (headings.length === 0) {
    return -1;
  }

  const maxScrollY = scrollHeight - viewportHeight;
  if (maxScrollY > 0 && scrollY > 0 && scrollY >= maxScrollY - 2) {
    return headings.length - 1;
  }

  // 앵커 이동 시 제목이 스크롤 여백에 맞춰지므로 픽셀 반올림 오차까지 허용합니다.
  const index = headings.findLastIndex(
    ({ top, scrollMarginTop }) => top <= Math.max(summaryHeight + 16, scrollMarginTop + 4),
  );
  return Math.max(0, index);
}
