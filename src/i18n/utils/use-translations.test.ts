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

test("한국어와 영어의 번역 키가 같고 모든 문구에 공백 외의 문자가 있다", () => {
  expect(Object.keys(UI.ko).sort()).toEqual(Object.keys(UI.en).sort());

  for (const [locale, messages] of Object.entries(UI)) {
    for (const [key, message] of Object.entries(messages)) {
      expect(message, `${locale}.${key}`).toMatch(/\S/);
    }
  }
});
