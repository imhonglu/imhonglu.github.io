export const LANGUAGES = {
  ko: "한국어",
  en: "English",
};

export type Locale = keyof typeof LANGUAGES;

export const DEFAULT_LOCALE = "en";

export const OG_LOCALES = {
  ko: "ko_KR",
  en: "en_US",
} as const;

export const UI = {
  ko: {
    title: "imhonglu's blog",
    description: "TypeScript, 타입 시스템, 그리고 개발자 경험 이야기",

    "nav.home": "블로그",
    "nav.about": "소개",
    "sr.social.linkedin": "imhonglu의 링크드인 프로필로 이동하기",
    "sr.social.github": "imhonglu의 깃허브 프로필로 이동하기",
    "sr.social.rss": "RSS 피드 구독하기",

    "languageSelect.accessibleLabel": "언어 선택",

    "themeSelect.accessibleLabel": "테마 선택",
    "themeSelect.dark": "어두운",
    "themeSelect.light": "밝은",
    "themeSelect.auto": "자동",

    "blog.lastUpdatedOn": "마지막 업데이트",
    "blog.tableOfContents": "목차",
    "blog.overview": "개요",

    "notFound.title": "페이지를 찾을 수 없습니다",
    "notFound.heading": "404",
    "notFound.description": "요청하신 페이지가 존재하지 않거나 이동되었습니다.",
    "notFound.backHome": "블로그 홈으로 돌아가기",
  },
  en: {
    title: "imhonglu's blog",
    description:
      "Writing about TypeScript, Type Systems, and Developer Experience",

    "nav.home": "Blog",
    "nav.about": "About",
    "sr.social.linkedin": "Go to imhonglu's LinkedIn profile",
    "sr.social.github": "Go to imhonglu's GitHub profile",
    "sr.social.rss": "Subscribe to RSS feed",

    "languageSelect.accessibleLabel": "Language Select",

    "themeSelect.accessibleLabel": "Theme Select",
    "themeSelect.dark": "Dark",
    "themeSelect.light": "Light",
    "themeSelect.auto": "Auto",

    "blog.lastUpdatedOn": "Last updated on",
    "blog.tableOfContents": "Table of Contents",
    "blog.overview": "Overview",

    "notFound.title": "Page Not Found",
    "notFound.heading": "404",
    "notFound.description":
      "The page you are looking for does not exist or has been moved.",
    "notFound.backHome": "Back to blog home",
  },
} as const;
