import { expect, test } from "vitest";

import { DEFAULT_LOCALE, UI } from "../consts";
import { useTranslations } from "./use-translations";

test.each([
  ["ko", UI.ko["home.viewAll"]],
  ["en", UI.en["home.viewAll"]],
])("%s에 해당하는 문구를 반환한다", (locale, expected) => {
  const t = useTranslations(locale);

  expect(t("home.viewAll")).toBe(expected);
});

test.each([undefined, "fr", "constructor"])(
  "언어 코드가 %j이면 기본 언어 문구를 반환한다",
  (locale) => {
    const t = useTranslations(locale);

    expect(t("home.viewAll")).toBe(UI[DEFAULT_LOCALE]["home.viewAll"]);
  },
);

test.each([
  ["nav.primaryLabel", "주 내비게이션", "Primary navigation"],
  ["a11y.skipToContent", "본문으로 건너뛰기", "Skip to content"],
  ["home.viewAllWriting", "글 전체 보기", "View all writing"],
  ["home.viewAllPlay", "게임 전체 보기", "View all games"],
  ["blog.empty", "아직 공개된 글이 없습니다.", "No published posts yet."],
] as const)("%s의 한국어와 영어 문구를 반환한다", (key, ko, en) => {
  expect(useTranslations("ko")(key)).toBe(ko);
  expect(useTranslations("en")(key)).toBe(en);
});

test("한국어와 영어에 같은 번역 키가 있다", () => {
  expect(Object.keys(UI.ko).sort()).toEqual(Object.keys(UI.en).sort());
});
