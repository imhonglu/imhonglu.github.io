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
