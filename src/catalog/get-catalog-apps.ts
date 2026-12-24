import type { Locale } from "../i18n/consts";

/** 카탈로그에서 구분하는 앱 유형입니다. */
export type AppKind = "game" | "tool";

/** 앱 실행 링크와 언어별 소개에 필요한 정보입니다. */
export interface CatalogApp {
  readonly id: string;
  readonly kind: AppKind;
  readonly href: string;
  /** 외부 링크 여부입니다. 생략하면 내부 링크로 처리합니다. */
  readonly isExternal?: boolean;
  readonly locales?: readonly Locale[];
  readonly title: Record<Locale, string>;
  readonly summary: Record<Locale, string>;
  readonly tags: readonly string[];
}

/** 사이트에 공개한 앱 목록입니다. */
const CATALOG_APPS: readonly CatalogApp[] = [
  {
    id: "holdem",
    kind: "game",
    href: "/holdem/",
    locales: ["ko", "en"],
    title: { ko: "Texas Hold'em", en: "Texas Hold'em" },
    summary: {
      ko: "2~6인 노리밋 텍사스 홀덤 - AI 솔로 대전과 서버리스 WebRTC P2P 방",
      en: "2-to-6 player No-Limit Texas Hold'em with AI solo play and serverless WebRTC P2P rooms",
    },
    tags: ["TypeScript", "Poker", "AI", "WebRTC", "P2P"],
  },
];

/**
 * 카탈로그에서 조건에 맞는 앱을 등록 순서대로 반환합니다.
 *
 * @param kind - 조회할 앱 유형입니다. 생략하면 모든 앱을 반환합니다.
 * @param catalog - 조회할 목록입니다. 생략하면 사이트에 공개한 앱 목록을 사용합니다.
 */
export function getCatalogApps(
  kind?: AppKind,
  catalog: readonly CatalogApp[] = CATALOG_APPS,
): readonly CatalogApp[] {
  return kind === undefined ? catalog : catalog.filter((app) => app.kind === kind);
}
