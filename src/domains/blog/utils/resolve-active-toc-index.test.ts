import { describe, expect, test } from "vitest";

import { resolveActiveTocIndex } from "./resolve-active-toc-index.ts";

describe("resolveActiveTocIndex", () => {
  const page = {
    headings: [
      { top: 200, scrollMarginTop: 0 },
      { top: 400, scrollMarginTop: 0 },
      { top: 600, scrollMarginTop: 0 },
    ],
    summaryHeight: 0,
    scrollY: 0,
    scrollHeight: 2000,
    viewportHeight: 800,
  };

  test("제목이 없으면 -1을 반환한다", () => {
    expect(resolveActiveTocIndex({ ...page, headings: [] })).toBe(-1);
  });

  test.each([80, 100])(
    "스크롤 여백이 %ipx일 때 앵커로 이동한 제목을 선택한다",
    (scrollMarginTop) => {
      const headings = [
        { top: -200, scrollMarginTop: 0 },
        { top: scrollMarginTop, scrollMarginTop },
        { top: 200, scrollMarginTop },
      ];
      expect(resolveActiveTocIndex({ ...page, headings, summaryHeight: 60, scrollY: 300 })).toBe(1);
    },
  );

  test("앵커 여백을 4px까지 초과한 제목만 기준선을 지난 것으로 본다", () => {
    const headings = [
      { top: -200, scrollMarginTop: 0 },
      { top: 84, scrollMarginTop: 80 },
      { top: 84.25, scrollMarginTop: 80 },
    ];
    expect(resolveActiveTocIndex({ ...page, headings, scrollY: 300 })).toBe(1);
  });

  test("최상단에서 첫 제목이 기준선 아래에 있으면 첫 항목을 선택한다", () => {
    expect(resolveActiveTocIndex(page)).toBe(0);
  });

  test.each([700, 800, 801])(
    "문서가 %ipx이고 스크롤하지 않았으면 첫 항목을 유지한다",
    (scrollHeight) => {
      expect(resolveActiveTocIndex({ ...page, scrollHeight })).toBe(0);
    },
  );

  test("스크롤 범위가 없으면 오버스크롤로 생긴 양수 좌표를 하단 도달로 보지 않는다", () => {
    expect(resolveActiveTocIndex({ ...page, scrollHeight: 800, scrollY: 1 })).toBe(0);
  });

  test.each([1198, 1200])(
    "스크롤 가능한 문서의 하단 2px 이내에서 마지막 항목을 선택한다 (scrollY=%i)",
    (scrollY) => {
      expect(resolveActiveTocIndex({ ...page, scrollY })).toBe(2);
    },
  );

  test("하단까지 2px 넘게 남았으면 기준선에 걸친 마지막 제목을 선택한다", () => {
    const headings = [
      { top: -300, scrollMarginTop: 0 },
      { top: 84.25, scrollMarginTop: 80 },
      { top: 84.5, scrollMarginTop: 80 },
    ];
    expect(resolveActiveTocIndex({ ...page, headings, summaryHeight: 68.25, scrollY: 1197 })).toBe(
      1,
    );
  });

  test("중간 위치에서는 각 제목의 스크롤 여백을 따로 반영한다", () => {
    const headings = [
      { top: -300, scrollMarginTop: 0 },
      { top: 100, scrollMarginTop: 100 },
      { top: 104, scrollMarginTop: 80 },
    ];
    expect(resolveActiveTocIndex({ ...page, headings, scrollY: 500 })).toBe(1);
  });
});
