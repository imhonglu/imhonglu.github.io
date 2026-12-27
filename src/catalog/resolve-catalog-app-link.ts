// cspell:words noopener noreferrer

import type { Locale } from "../i18n/consts";
import type { CatalogApp } from "./get-catalog-apps";

/** 카탈로그 앱 항목에 연결할 최종 경로와 링크 속성입니다. */
export type ResolvedCatalogAppLink =
  | {
      readonly href: string;
      readonly isReloadRequired: true;
      readonly target?: never;
      readonly rel?: never;
    }
  | {
      readonly href: string;
      readonly isReloadRequired: false;
      readonly target: "_blank";
      readonly rel: "noopener noreferrer";
    };

/**
 * 내부 앱에는 언어별 경로를 적용하고 외부 앱에는 새 탭에서 열 링크 속성을 지정합니다.
 * 내부 앱의 `href`는 `/`로 시작하는 루트 기준 경로여야 합니다.
 * `locales`를 생략하거나 빈 배열로 지정하면 현재 언어를 그대로 적용합니다.
 * 현재 언어를 지원하지 않으면 첫 번째 지원 언어를 사용합니다.
 */
export function resolveCatalogAppLink(app: CatalogApp, locale: Locale): ResolvedCatalogAppLink {
  if (app.isExternal === true) {
    return {
      href: app.href,
      isReloadRequired: false,
      target: "_blank",
      rel: "noopener noreferrer",
    };
  }

  const appLocale = app.locales?.length && !app.locales.includes(locale) ? app.locales[0] : locale;

  return { href: `/${appLocale}${app.href}`, isReloadRequired: true };
}
