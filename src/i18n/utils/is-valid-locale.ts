import { UI } from "../consts";

/** 입력값이 사이트에서 지원하는 언어 코드인지 확인합니다. */
export function isValidLocale(lang: string): lang is keyof typeof UI {
  return Object.hasOwn(UI, lang);
}
