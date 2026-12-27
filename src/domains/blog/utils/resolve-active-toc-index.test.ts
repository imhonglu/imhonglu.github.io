/// <reference types="astro/client" />
// cspell:words maincontent

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

import { transform } from "@astrojs/compiler-rs";
import { satteri } from "@astrojs/markdown-satteri";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import ts from "typescript";
import { describe, expect, onTestFinished, test, vi } from "vitest";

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

  test.each([
    [16, 80],
    [20, 100],
  ])("기본 글꼴이 %ipx일 때 앵커로 이동한 제목을 선택한다", (_, scrollMarginTop) => {
    const headings = [
      { top: -200, scrollMarginTop: 0 },
      { top: scrollMarginTop, scrollMarginTop },
      { top: 200, scrollMarginTop },
    ];
    expect(resolveActiveTocIndex({ ...page, headings, summaryHeight: 60, scrollY: 300 })).toBe(1);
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

type AstroComponent = Parameters<AstroContainer["renderToString"]>[0];
const { "../layouts/blog-post.astro": BlogPost } = import.meta.glob<AstroComponent>(
  "../layouts/blog-post.astro",
  { eager: true, import: "default" },
);
// Astro가 서버 렌더링에서 생략하는 클라이언트 스크립트를 각 창에서 실행합니다.
const component = new URL("../components/table-of-contents.astro", import.meta.url);
const [script] = transform(readFileSync(component, "utf8")).scripts;
expect.assert(script.type === "inline" && script.code);
const { outputText } = ts.transpileModule(script.code, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
});

const container = await AstroContainer.create({
  astroConfig: { site: "https://imhonglu.github.io" },
});
const renderer = await satteri({ features: { smartPunctuation: false } }).createRenderer({});
const { code, metadata } = await renderer.render("## 한글 제목\n\n## MainContent");
const html = await container.renderToString(BlogPost, {
  props: {
    title: "목차",
    description: "목차 테스트",
    createdAt: new Date(),
    headings: metadata.headings,
  },
  slots: { default: code },
});

/** 각 창에서 서버가 렌더링한 본문을 먼저 붙이고 목차 스크립트를 실행합니다. */
function mountToc(width = 600, beforeMain = "") {
  const window = new Window({ width, height: 800 });
  onTestFinished(() => window.happyDOM.close());
  onTestFinished(() => {
    vi.restoreAllMocks();
  });
  const { document } = window;
  document.body.innerHTML = new window.DOMParser().parseFromString(
    html,
    "text/html",
  ).body.innerHTML;

  const toc = document.querySelector("table-of-contents");
  const link = toc?.querySelector("a");
  const details = toc?.querySelector("details");
  const summary = toc?.querySelector("summary");
  const main = document.querySelector("main");
  const [first, korean, last] = document.querySelectorAll("article :is(h1,h2)");
  expect.assert(toc && link && details && summary && main && first && korean && last);
  main.insertAdjacentHTML("beforebegin", beforeMain);
  vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(2000);
  vi.spyOn(summary, "getBoundingClientRect").mockReturnValue(new window.DOMRect(0, 0, 600, 68.25));
  vi.spyOn(first, "getBoundingClientRect").mockReturnValue(new window.DOMRect(0, 200));
  vi.spyOn(korean, "getBoundingClientRect").mockReturnValue(new window.DOMRect(0, 400));
  vi.spyOn(last, "getBoundingClientRect").mockReturnValue(new window.DOMRect(0, 600));

  const disconnectIntersection = vi.spyOn(window.IntersectionObserver.prototype, "disconnect");
  const disconnectResize = vi.spyOn(window.ResizeObserver.prototype, "disconnect");

  runInNewContext(outputText, {
    exports: {},
    require: createRequire(component),
    window,
    document,
    HTMLElement: window.HTMLElement,
    Node: window.Node,
    customElements: window.customElements,
    matchMedia: window.matchMedia.bind(window),
    getComputedStyle: window.getComputedStyle.bind(window),
    IntersectionObserver: window.IntersectionObserver,
    ResizeObserver: window.ResizeObserver,
  });
  const pressEscape = () =>
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
  return {
    window,
    document,
    toc,
    details,
    summary,
    main,
    link,
    korean,
    last,
    pressEscape,
    disconnectIntersection,
    disconnectResize,
  };
}

describe("table-of-contents", () => {
  test("바로가기와 MainContent 제목을 구분한다", () => {
    const { window, document, main, toc, last } = mountToc();
    expect(main.id).toBe("MainContent");
    expect(document.querySelector('a[href="#MainContent"]')).not.toBeNull();
    expect(document.getElementById("MainContent")).toBe(main);
    expect(last.tagName).toBe("H2");
    expect(last.id).toBe("maincontent");
    expect(document.getElementById("maincontent")).toBe(last);
    expect(toc.querySelector('[aria-current="true"]')?.getAttribute("href")).toBe("#Overview");

    vi.spyOn(last, "getBoundingClientRect").mockReturnValue(new window.DOMRect(0, 80));
    window.dispatchEvent(new window.Event("scroll"));
    expect(toc.querySelector('[aria-current="true"]')?.getAttribute("href")).toBe("#maincontent");
    expect(toc.querySelector(".mobile-label")?.textContent).toBe("MainContent");
  });

  test("제목의 스크롤 여백이 바뀌면 앵커가 가리키는 한글 제목을 표시한다", () => {
    const { window, toc, korean } = mountToc();
    vi.spyOn(korean, "getBoundingClientRect").mockReturnValue(new window.DOMRect(0, 100));
    korean.setAttribute("style", "scroll-margin-top: 100px");
    window.dispatchEvent(new window.Event("resize"));
    expect(toc.querySelector('[aria-current="true"]')?.getAttribute("href")).toBe("#한글-제목");
  });

  test("본문 밖에 같은 ID가 먼저 나타나도 본문 제목을 추적한다", () => {
    const { window, toc, korean } = mountToc(600, '<h2 id="한글-제목">본문 밖</h2>');
    expect(toc.querySelector('[aria-current="true"]')?.getAttribute("href")).toBe("#Overview");

    vi.spyOn(korean, "getBoundingClientRect").mockReturnValue(new window.DOMRect(0, 80));
    window.dispatchEvent(new window.Event("scroll"));
    expect(toc.querySelector(".mobile-label")?.textContent).toBe("한글 제목");
  });

  test("한 화면에 들어오는 문서에서는 첫 항목을 표시한다", () => {
    const { window, document, toc } = mountToc();
    vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(800);
    window.dispatchEvent(new window.Event("scroll"));
    expect(toc.querySelector('[aria-current="true"]')?.getAttribute("href")).toBe("#Overview");
  });

  test("모바일 목차 안에서 Escape를 누르면 목차를 닫고 요약으로 포커스를 돌린다", () => {
    const { document, details, link, summary, pressEscape } = mountToc();
    details.open = true;
    link.focus();
    expect(document.activeElement).toBe(link);

    pressEscape();
    expect(details.open).toBe(false);
    expect(document.activeElement).toBe(summary);
  });

  test("모바일 목차 밖에서 Escape를 누르면 목차만 닫고 포커스를 유지한다", () => {
    const { document, details, main, pressEscape } = mountToc();
    details.open = true;
    main.focus();
    expect(document.activeElement).toBe(main);

    pressEscape();
    expect(details.open).toBe(false);
    expect(document.activeElement).toBe(main);
  });

  test("데스크톱에서는 Escape를 눌러도 목차와 포커스를 유지한다", () => {
    const { document, details, link, pressEscape } = mountToc(1600);
    expect(details.open).toBe(true);
    link.focus();

    pressEscape();
    expect(details.open).toBe(true);
    expect(document.activeElement).toBe(link);
  });

  test("목차를 제거하면 옵저버를 해제하고 창과 details 이벤트에 반응하지 않는다", () => {
    const {
      window,
      document,
      toc,
      details,
      last,
      pressEscape,
      disconnectIntersection,
      disconnectResize,
    } = mountToc();
    toc.remove();
    expect(disconnectIntersection).toHaveBeenCalledOnce();
    expect(disconnectResize).toHaveBeenCalledOnce();

    details.open = true;
    pressEscape();
    document.body.click();
    expect(details.open).toBe(true);

    const measure = vi.spyOn(last, "getBoundingClientRect").mockClear();
    details.dispatchEvent(new window.Event("toggle"));
    window.dispatchEvent(new window.Event("scroll"));
    window.dispatchEvent(new window.Event("resize"));
    expect(measure).not.toHaveBeenCalled();
  });
});
