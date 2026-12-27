/// <reference types="astro/client" />

// cspell:words noopener noreferrer

import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { afterAll, expect, test } from "vitest";

import type { CatalogApp } from "../../catalog/get-catalog-apps";

/** 타입 검사에서 .astro 모듈을 직접 해석할 수 없어 컨테이너의 입력 타입을 사용합니다. */
type AstroComponent = Parameters<AstroContainer["renderToString"]>[0];
const { "./catalog-app-link.astro": CatalogAppLink } = import.meta.glob<AstroComponent>(
  "./catalog-app-link.astro",
  { eager: true, import: "default" },
);

const container = await AstroContainer.create();
const window = new Window();
afterAll(() => window.happyDOM.close());

const app = {
  id: "holdem",
  kind: "game",
  href: "/holdem/",
  locales: ["ko", "en"],
  title: { ko: "홀덤", en: "Holdem" },
  summary: { ko: "카드 게임", en: "Card game" },
  tags: [],
} satisfies CatalogApp;

async function renderLink(app: CatalogApp, slotHtml = "<span>커스텀 슬롯</span>") {
  const html = await container.renderToString(CatalogAppLink, {
    props: { app, locale: "ko", "aria-label": "게임 실행" },
    slots: { default: slotHtml },
  });
  const link = new window.DOMParser().parseFromString(html, "text/html").querySelector("a");
  expect.assert(link);
  return link;
}

test("내부 앱 링크는 현재 탭에서 새로 로드하고 슬롯과 접근성 레이블을 전달한다", async () => {
  const link = await renderLink(app);

  expect(link.getAttribute("href")).toBe("/ko/holdem/");
  expect(link.hasAttribute("data-astro-reload")).toBe(true);
  expect(link.hasAttribute("target")).toBe(false);
  expect(link.hasAttribute("rel")).toBe(false);
  expect(link.querySelector("span")?.textContent).toBe("커스텀 슬롯");
  expect(link.getAttribute("aria-label")).toBe("게임 실행");
});

test("한국어 페이지에서 영어 전용 앱은 영어 경로로 새로 로드한다", async () => {
  const link = await renderLink({ ...app, id: "maze", href: "/maze/", locales: ["en"] });

  expect(link.getAttribute("href")).toBe("/en/maze/");
  expect(link.hasAttribute("data-astro-reload")).toBe(true);
});

test("외부 앱 링크는 쿼리와 해시를 유지하며 새 탭에서 열린다", async () => {
  const href = "https://example.com/app?ref=home#demo";
  const link = await renderLink({ ...app, href, isExternal: true });

  expect(link.getAttribute("href")).toBe(href);
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  expect(link.hasAttribute("data-astro-reload")).toBe(false);
});
