import { expect, test } from "vitest";

import { isValidLocale } from "./is-valid-locale";

test.each(["ko", "en"])("지원하는 언어 코드 %j를 허용한다", (lang) => {
  expect(isValidLocale(lang)).toBe(true);
});

test.each(["fr", "", "constructor", "toString", "__proto__"])(
  "지원하지 않는 언어 코드 %j를 거부한다",
  (lang) => {
    expect(isValidLocale(lang)).toBe(false);
  },
);
