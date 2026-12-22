import type { Locale } from "../i18n/consts";

/** 카탈로그에서 구분하는 앱 유형입니다. */
export type AppKind = "game" | "tool";

/** 앱 실행 링크와 언어별 소개에 필요한 정보입니다. */
export interface CatalogApp {
  readonly id: string;
  readonly kind: AppKind;
  readonly href: string;
  readonly external?: boolean;
  readonly locales?: readonly Locale[];
  readonly title: Record<Locale, string>;
  readonly summary: Record<Locale, string>;
  readonly tags: readonly string[];
}

/** 사이트에 공개한 앱 목록입니다. */
export const CATALOG_APPS: readonly CatalogApp[] = [];

/** 유형을 생략하면 모든 앱을, 지정하면 해당 유형의 앱을 반환합니다. */
export function getCatalogApps(kind?: AppKind): readonly CatalogApp[] {
  return kind === undefined ? CATALOG_APPS : CATALOG_APPS.filter((app) => app.kind === kind);
}
