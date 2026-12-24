import { DEFAULT_LOCALE, UI } from "../consts";
import { isValidLocale } from "./is-valid-locale";

/**
 * 지정한 언어의 화면 문구를 조회하는 함수를 반환합니다.
 * 언어 코드를 생략하거나 지원하지 않는 코드를 지정하면 기본 언어의 문구를 사용합니다.
 */
export function useTranslations(locale?: string) {
  const t = (key: keyof (typeof UI)[typeof DEFAULT_LOCALE]) => {
    if (!locale || !isValidLocale(locale)) {
      return UI[DEFAULT_LOCALE][key];
    }

    return UI[locale][key];
  };

  return t;
}
