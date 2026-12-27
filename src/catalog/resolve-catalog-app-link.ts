// cspell:words noopener noreferrer

import type { Locale } from "../i18n/consts";
import type { CatalogApp } from "./get-catalog-apps";

/** 카탈로그 앱 링크의 목적지와 탐색 방식입니다. */
export interface ResolvedCatalogAppLink {
  readonly href: string;
  readonly isReloadRequired: boolean;
  readonly target?: "_blank";
  readonly rel?: "noopener noreferrer";
}

/** 내부 앱에는 지원 언어 경로를 적용하고 외부 앱에는 새 탭에서 열 링크 속성을 지정합니다. */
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
