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

test("지원 언어를 생략한 내부 앱은 현재 언어를 유지한다", () => {
  expect(resolveCatalogAppLink(app, "ko").href).toBe("/ko/maze/");
});

test("지원 언어 목록이 빈 내부 앱은 현재 언어를 유지한다", () => {
  expect(resolveCatalogAppLink({ ...app, locales: [] }, "en").href).toBe("/en/maze/");
});

test("외부 앱은 원래 주소를 새 탭에서 열고 페이지 새로고침을 요구하지 않는다", () => {
  const href = "https://example.com/maze/";
  const link = resolveCatalogAppLink({ ...app, href, isExternal: true, locales: ["en"] }, "ko");

  expect(link).toStrictEqual({
    href,
    isReloadRequired: false,
    target: "_blank",
    rel: "noopener noreferrer",
  });
});
