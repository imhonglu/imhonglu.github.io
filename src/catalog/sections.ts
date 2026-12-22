/** 상단 내비게이션에서 선택할 수 있는 섹션입니다. */
export type SectionId = "blog" | "play" | "about";

/** 섹션의 공통 경로와 번역 키입니다. */
export interface SiteSection {
  readonly id: SectionId;
  readonly href: string;
  readonly labelKey: "nav.blog" | "nav.play" | "nav.about";
}

/** 상단 내비게이션에 표시할 순서로 정렬한 섹션 목록입니다. */
export const SITE_SECTIONS: readonly SiteSection[] = [
  { id: "blog", href: "/blog/", labelKey: "nav.blog" },
  { id: "play", href: "/play/", labelKey: "nav.play" },
  { id: "about", href: "/about/", labelKey: "nav.about" },
];
