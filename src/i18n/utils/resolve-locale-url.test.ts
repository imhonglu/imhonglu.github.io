import { expect, test } from "vitest";

import { resolveLocaleUrl } from "./resolve-locale-url";

test("언어를 바꿔도 방 초대 쿼리와 해시를 유지한다", () => {
  const url = new URL("https://example.com/en/play/holdem/?room=PLAY23#top");

  expect(resolveLocaleUrl(url, "ko")).toBe("/ko/play/holdem/?room=PLAY23#top");
});

test("번역이 있는 글은 쿼리 인코딩과 해시를 유지한다", () => {
  const url = new URL("https://example.com/ko/blog/post/?q=a%20b#intro");

  expect(resolveLocaleUrl(url, "en", { alternateLocales: ["ko", "en"] })).toBe(
    "/en/blog/post/?q=a%20b#intro",
  );
});

test.each([
  ["/en/holdem/?room=PLAY23#top", "/ko/holdem/?room=PLAY23#top"],
  ["/holdem/?room=PLAY23#top", "/ko/"],
  ["/en/index.html", "/ko/"],
  ["/en/play/index.html?room=PLAY23", "/ko/play/?room=PLAY23"],
  ["/play/holdem/?room=PLAY23#top", "/ko/"],
  ["/constructor/play/", "/ko/"],
])("%s 경로를 %s로 변환한다", (path, expected) => {
  expect(resolveLocaleUrl(new URL(path, "https://example.com"), "ko")).toBe(expected);
});

test("404 페이지에서는 쿼리와 해시 없이 홈으로 이동한다", () => {
  const url = new URL("https://example.com/en/missing/?room=PLAY23#top");

  expect(resolveLocaleUrl(url, "ko", { isNotFound: true })).toBe("/ko/");
});

test("번역이 없는 글에서는 쿼리와 해시 없이 홈으로 이동한다", () => {
  const url = new URL("https://example.com/ko/blog/post/?room=PLAY23#top");

  expect(resolveLocaleUrl(url, "en", { alternateLocales: ["ko"] })).toBe("/en/");
});
