/// <reference types="astro/client" />
// cspell:words maincontent

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

import { transform } from "@astrojs/compiler-rs";
import { satteri } from "@astrojs/markdown-satteri";
import type { AstroContainerOptions } from "astro/container";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { Element } from "happy-dom";
import { Window } from "happy-dom";
import ts from "typescript";
import { describe, expect, onTestFinished, test, vi } from "vitest";

type AstroComponent = Parameters<AstroContainer["renderToString"]>[0];
const { "../layouts/blog-post.astro": BlogPost } = import.meta.glob<AstroComponent>(
  "../layouts/blog-post.astro",
  { eager: true, import: "default" },
);
// Astro가 서버 렌더링에서 생략하는 클라이언트 스크립트를 각 창에서 실행합니다.
const component = new URL("./table-of-contents.astro", import.meta.url);
const [script] = transform(readFileSync(component, "utf8")).scripts;
expect.assert(script.type === "inline" && script.code);
const { outputText } = ts.transpileModule(script.code, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
});

// AstroContainer는 매니페스트의 언어 설정과 요청 경로로 currentLocale을 결정합니다.
const { manifest } =
  await vi.importActual<Pick<AstroContainerOptions, "manifest">>("virtual:astro:manifest");
expect.assert(manifest?.site);
const site = manifest.site;
const container = await AstroContainer.create({ manifest });
const renderer = await satteri().createRenderer({});
const { code, metadata } = await renderer.render("## 개요\n\n## 한글 제목\n\n## MainContent");

function renderPost(locale: string) {
  return container.renderToString(BlogPost, {
    request: new Request(new URL(`/${locale}/blog/test/`, site)),
    props: {
      title: "목차",
      description: "목차 테스트",
      createdAt: new Date(),
      headings: metadata.headings,
    },
    slots: { default: code },
  });
}

const posts = { ko: await renderPost("ko"), en: await renderPost("en") };

/** 관찰 중인 요소에 대해서만 테스트에서 직접 알림을 보냅니다. */
function createObserverFake() {
  const targets = new Set<Element>();
  let notify: () => void;

  class Observer {
    constructor(callback: () => void) {
      notify = callback;
    }

    observe(target: Element) {
      targets.add(target);
    }

    disconnect() {
      targets.clear();
    }
  }

  return {
    Observer,
    targets,
    fire(target: Element) {
      if (targets.has(target)) {
        notify();
      }
    },
  };
}

/** 각 창에 서버가 렌더링한 본문을 붙이고 실제 목차 스크립트를 실행합니다. */
function mountToc({
  width = 600,
  locale = "ko",
  duplicate = false,
}: {
  width?: number;
  locale?: keyof typeof posts;
  duplicate?: boolean;
} = {}) {
  const window = new Window({ width, height: 800, url: site });
  onTestFinished(() => window.happyDOM.close());
  onTestFinished(() => {
    vi.restoreAllMocks();
  });
  const { document } = window;
  document.body.innerHTML = new window.DOMParser().parseFromString(
    posts[locale],
    "text/html",
  ).body.innerHTML;

  const toc = document.querySelector("table-of-contents");
  const details = toc?.querySelector("details");
  const summary = toc?.querySelector("summary");
  const label = toc?.querySelector(".mobile-label");
  const main = document.querySelector("main");
  const [first, overview, korean, last] = document.querySelectorAll("article :is(h1,h2)");
  expect.assert(toc && details && summary && label && main && first && overview && korean && last);
  const [link, overviewLink, koreanLink, lastLink] = toc.querySelectorAll("a");
  expect.assert(link && overviewLink && koreanLink && lastLink);
  if (duplicate) {
    main.insertAdjacentHTML("beforebegin", '<h2 id="한글-제목">본문 밖</h2>');
    korean.insertAdjacentHTML("afterend", '<h2 id="한글-제목">중복</h2>');
  }

  const scrollY = vi.spyOn(window, "scrollY", "get").mockReturnValue(0);
  vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(2000);
  vi.spyOn(summary, "getBoundingClientRect").mockReturnValue(
    new window.DOMRect(0, 0, width, 68.25),
  );
  function position(heading: typeof first, top: number) {
    vi.spyOn(heading, "getBoundingClientRect").mockReturnValue(new window.DOMRect(0, top));
  }
  position(first, 200);
  position(overview, 300);
  position(korean, 400);
  position(last, 600);

  const intersection = createObserverFake();
  const resize = createObserverFake();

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
    IntersectionObserver: intersection.Observer,
    ResizeObserver: resize.Observer,
  });

  function scrollTo(y: number) {
    scrollY.mockReturnValue(y);
    window.dispatchEvent(new window.Event("scroll"));
  }
  const pressEscape = () =>
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
  const activeLinks = () => Array.from(toc.querySelectorAll('[aria-current="true"]'));
  return {
    window,
    document,
    toc,
    details,
    summary,
    label,
    main,
    link,
    overviewLink,
    koreanLink,
    lastLink,
    first,
    overview,
    korean,
    last,
    pressEscape,
    intersection,
    resize,
    position,
    scrollTo,
    activeLinks,
  };
}

describe("table-of-contents", () => {
  test("한국어 글의 개요 링크와 본문의 개요 제목을 각각 추적한다", () => {
    const {
      document,
      first,
      overview,
      link,
      overviewLink,
      label,
      position,
      scrollTo,
      activeLinks,
    } = mountToc();
    expect(first.tagName).toBe("H1");
    expect(document.getElementById("Overview")).toBe(first);
    expect(link.getAttribute("href")).toBe("#Overview");
    expect(overview.tagName).toBe("H2");
    expect(document.getElementById("개요")).toBe(overview);
    expect(overviewLink.getAttribute("href")).toBe("#개요");
    expect(activeLinks()).toEqual([link]);
    expect(label.textContent).toBe("개요");

    position(overview, 80);
    scrollTo(220);
    expect(activeLinks()).toEqual([overviewLink]);
    expect(label.textContent).toBe("개요");
  });

  test("영어 글의 첫 항목은 Overview로 표시한다", () => {
    const { label, activeLinks, link } = mountToc({ locale: "en" });
    expect(activeLinks()).toEqual([link]);
    expect(label.textContent).toBe("Overview");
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
    const { document, details, link, pressEscape } = mountToc({ width: 1600 });
    expect(details.open).toBe(true);
    link.focus();

    pressEscape();
    expect(details.open).toBe(true);
    expect(document.activeElement).toBe(link);
  });

  test("본문 바로가기와 MainContent 제목의 목차 링크를 구분한다", () => {
    const { document, main, toc, last, lastLink, activeLinks, label, position, scrollTo } =
      mountToc();
    expect(toc.closest("aside")).not.toBeNull();
    expect(document.querySelector('a[href="#MainContent"]')).not.toBeNull();
    expect(document.getElementById("MainContent")).toBe(main);
    expect(last.tagName).toBe("H2");
    expect(document.getElementById("maincontent")).toBe(last);
    expect(lastLink.getAttribute("href")).toBe("#maincontent");

    position(last, 80);
    scrollTo(520);
    expect(activeLinks()).toEqual([lastLink]);
    expect(label.textContent).toBe("MainContent");
  });

  test("본문 제목이 교차하면 해당 목차 항목을 표시한다", () => {
    const { intersection, first, overview, korean, last, position, activeLinks, koreanLink } =
      mountToc();
    expect(intersection.targets).toEqual(new Set([first, overview, korean, last]));
    position(korean, 80);
    intersection.fire(korean);
    expect(activeLinks()).toEqual([koreanLink]);
  });

  test("요약 크기가 바뀌면 제목의 스크롤 여백을 다시 읽는다", () => {
    const { resize, summary, korean, position, activeLinks, koreanLink } = mountToc();
    expect(resize.targets).toEqual(new Set([summary]));
    position(korean, 100);
    korean.setAttribute("style", "scroll-margin-top: 100px");
    resize.fire(summary);
    expect(activeLinks()).toEqual([koreanLink]);
  });

  test("같은 ID가 여러 번 나와도 본문 안의 첫 번째 제목만 추적한다", () => {
    const { korean, position, activeLinks, link, koreanLink, scrollTo } = mountToc({
      duplicate: true,
    });
    expect(activeLinks()).toEqual([link]);
    position(korean, 80);
    scrollTo(320);
    expect(activeLinks()).toEqual([koreanLink]);
  });

  test("한 화면에 들어오는 문서에서는 첫 항목을 표시한다", () => {
    const { document, scrollTo, activeLinks, link } = mountToc();
    vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(800);
    scrollTo(0);
    expect(activeLinks()).toEqual([link]);
  });

  test("모바일 목차를 펼쳐 본문이 밀려도 현재 절을 유지하고 닫을 때 갱신한다", () => {
    const page = mountToc();
    page.position(page.overview, -150);
    page.position(page.korean, 80);
    page.scrollTo(320);
    expect(page.activeLinks()).toEqual([page.koreanLink]);

    page.position(page.overview, 50);
    page.position(page.korean, 280);
    page.details.open = true;
    page.intersection.fire(page.korean);
    expect(page.activeLinks()).toEqual([page.koreanLink]);
    expect(page.label.textContent).toBe("한글 제목");

    page.position(page.last, 80);
    page.details.open = false;
    expect(page.activeLinks()).toEqual([page.lastLink]);
  });

  test.each([600, 1600])(
    "너비가 %ipx일 때 하단에서 선택한 끝에서 두 번째 절을 다시 스크롤할 때까지 유지한다",
    (width) => {
      const { details, koreanLink, lastLink, scrollTo, intersection, last, activeLinks, label } =
        mountToc({ width });
      scrollTo(1200);
      expect(activeLinks()).toEqual([lastLink]);
      details.open = true;
      koreanLink.click();
      expect(activeLinks()).toEqual([koreanLink]);
      expect(label.textContent).toBe("한글 제목");
      expect(details.open).toBe(width === 1600);

      intersection.fire(last);
      scrollTo(1200);
      expect(activeLinks()).toEqual([koreanLink]);

      scrollTo(1100);
      scrollTo(1200);
      expect(activeLinks()).toEqual([lastLink]);
    },
  );

  test("하단에서 뒤로 가면 같은 스크롤 위치에서도 마지막 절을 복원한다", () => {
    const { window, koreanLink, lastLink, scrollTo, activeLinks, label } = mountToc();
    scrollTo(1200);
    lastLink.click();
    expect(activeLinks()).toEqual([lastLink]);
    koreanLink.click();
    expect(activeLinks()).toEqual([koreanLink]);

    window.history.replaceState(null, "", "#maincontent");
    window.dispatchEvent(new window.Event("popstate"));
    expect(activeLinks()).toEqual([lastLink]);
    expect(label.textContent).toBe("MainContent");
  });

  test.each(["popstate", "hashchange"])(
    "%s로 한글 절을 선택하고 목차 제거 후에는 무시한다",
    (type) => {
      const { window, toc, koreanLink, scrollTo, activeLinks } = mountToc();
      scrollTo(1200);
      window.history.replaceState(null, "", "#한글-제목");
      window.dispatchEvent(new window.Event(type));
      scrollTo(1200);
      expect(activeLinks()).toEqual([koreanLink]);

      toc.remove();
      window.history.replaceState(null, "", "#maincontent");
      window.dispatchEvent(new window.Event(type));
      expect(activeLinks()).toEqual([koreanLink]);
    },
  );

  test.each(["/", "#missing"])("목차에 없는 주소 %s에서는 스크롤 추적을 재개한다", (url) => {
    const { window, koreanLink, lastLink, scrollTo, activeLinks } = mountToc();
    scrollTo(1200);
    koreanLink.click();
    expect(activeLinks()).toEqual([koreanLink]);

    window.history.replaceState(null, "", url);
    window.dispatchEvent(new window.Event("hashchange"));
    expect(activeLinks()).toEqual([lastLink]);
  });

  test.each([1199.25, 1200])(
    "앵커 이동으로 문서 하단에 도달해도 클릭한 절을 유지한다 (scrollY=%f)",
    (scrollY) => {
      const { link, koreanLink, activeLinks, scrollTo } = mountToc({ width: 1600 });
      scrollTo(1000);
      koreanLink.click();
      expect(activeLinks()).toEqual([koreanLink]);
      scrollTo(scrollY);
      expect(activeLinks()).toEqual([koreanLink]);
      scrollTo(1000);
      expect(activeLinks()).toEqual([link]);
    },
  );

  test("데스크톱에서는 요약을 클릭해도 목차를 접지 않는다", () => {
    const { details, summary } = mountToc({ width: 1600 });
    summary.click();
    expect(details.open).toBe(true);
  });

  test("모바일에서는 요약을 클릭해 목차를 여닫는다", () => {
    const { details, summary } = mountToc();
    summary.click();
    expect(details.open).toBe(true);
    summary.click();
    expect(details.open).toBe(false);
  });

  test("목차를 제거하면 관찰을 중단하고 창과 details 이벤트에 반응하지 않는다", () => {
    const { window, document, toc, details, last, pressEscape, intersection, resize } = mountToc();
    toc.remove();
    expect(intersection.targets.size).toBe(0);
    expect(resize.targets.size).toBe(0);

    details.open = true;
    pressEscape();
    document.body.click();
    expect(details.open).toBe(true);

    details.open = false;
    const measure = vi.spyOn(last, "getBoundingClientRect").mockClear();
    details.dispatchEvent(new window.Event("toggle"));
    window.dispatchEvent(new window.Event("scroll"));
    window.dispatchEvent(new window.Event("resize"));
    expect(measure).not.toHaveBeenCalled();
  });
});
