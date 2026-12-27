// cspell:words noopener noreferrer

import { expect, test } from "vitest";

import type { CatalogApp } from "./get-catalog-apps";
import { resolveCatalogAppLink } from "./resolve-catalog-app-link";

const app = {
  id: "maze",
  kind: "game",
  href: "/maze/",
  title: { ko: "미로", en: "Maze" },
  summary: { ko: "출구 찾기", en: "Find the exit" },
  tags: [],
} satisfies CatalogApp;

test("현재 언어를 지원하는 내부 앱은 같은 탭에서 현재 언어로 새로 로드한다", () => {
  const link = resolveCatalogAppLink({ ...app, locales: ["en", "ko"] }, "ko");

  expect(link).toStrictEqual({ href: "/ko/maze/", isReloadRequired: true });
});

test("현재 언어를 지원하지 않는 내부 앱은 첫 번째 지원 언어로 연결한다", () => {
  const link = resolveCatalogAppLink({ ...app, locales: ["ko"] }, "en");

  expect(link).toStrictEqual({ href: "/ko/maze/", isReloadRequired: true });
});

test("한국어와 영어를 지원하는 내부 앱은 영어 페이지에서 영어로 연결한다", () => {
  const link = resolveCatalogAppLink(
    { ...app, id: "holdem", href: "/holdem/", locales: ["ko", "en"] },
    "en",
  );

  expect(link).toStrictEqual({ href: "/en/holdem/", isReloadRequired: true });
});

test("영어 전용 내부 앱은 한국어 페이지에서도 영어로 연결한다", () => {
  const link = resolveCatalogAppLink({ ...app, locales: ["en"] }, "ko");

  expect(link).toStrictEqual({ href: "/en/maze/", isReloadRequired: true });
});

test("isExternal이 false인 앱은 내부 앱으로 처리한다", () => {
  const link = resolveCatalogAppLink({ ...app, isExternal: false }, "ko");

  expect(link).toStrictEqual({ href: "/ko/maze/", isReloadRequired: true });
});

test("지원 언어를 생략한 내부 앱은 현재 언어를 유지한다", () => {
  const link = resolveCatalogAppLink(app, "en");

  expect(link).toStrictEqual({ href: "/en/maze/", isReloadRequired: true });
});

test("지원 언어 목록이 빈 내부 앱은 현재 언어를 유지한다", () => {
  const link = resolveCatalogAppLink({ ...app, locales: [] }, "en");

  expect(link).toStrictEqual({ href: "/en/maze/", isReloadRequired: true });
});

test.each(["https://example.com/maze/", "https://example.com/app?ref=home#demo"])(
  "외부 앱은 원래 주소 %s를 새 탭에서 열고 페이지 새로고침을 요구하지 않는다",
  (href) => {
    const link = resolveCatalogAppLink({ ...app, href, isExternal: true, locales: ["en"] }, "ko");

    expect(link).toStrictEqual({
      href,
      isReloadRequired: false,
      target: "_blank",
      rel: "noopener noreferrer",
    });
  },
);
