/** 문서 높이와 스크롤 좌표의 반올림 차이를 허용합니다. */
const BOTTOM_SCROLL_TOLERANCE_PX = 2;
/** 화면 상단이나 고정 목차 아래에서 기준선까지의 거리입니다. */
const DEFAULT_BASELINE_OFFSET_PX = 16;
/** 앵커 이동 후 실제 위치와 예상 위치의 반올림 차이를 허용합니다. */
export const ANCHOR_SCROLL_TOLERANCE_PX = 4;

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
  if (maxScrollY > 0 && scrollY > 0 && scrollY >= maxScrollY - BOTTOM_SCROLL_TOLERANCE_PX) {
    return headings.length - 1;
  }

  const baseline = summaryHeight + DEFAULT_BASELINE_OFFSET_PX;
  const index = headings.findLastIndex(
    ({ top, scrollMarginTop }) =>
      top <= Math.max(baseline, scrollMarginTop + ANCHOR_SCROLL_TOLERANCE_PX),
  );
  return Math.max(0, index);
}
