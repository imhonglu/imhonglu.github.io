/** 언어 선택기에 표시할 지원 언어입니다. */
export const LANGUAGES = {
  ko: "한국어",
  en: "English",
};

/** 사이트에서 지원하는 언어 코드입니다. */
export type Locale = keyof typeof LANGUAGES;

/** 언어를 결정할 수 없을 때 사용할 기본 언어입니다. */
export const DEFAULT_LOCALE = "en";

/** 언어별 Open Graph 로케일입니다. */
export const OG_LOCALES = {
  ko: "ko_KR",
  en: "en_US",
} as const satisfies Record<Locale, string>;

/** 사이트의 언어별 화면 문구입니다. */
export const UI = {
  ko: {
    title: "imhonglu",
    description: "소프트웨어 엔지니어 정범구의 기술 기록과 작은 실험들",

    "a11y.skipToContent": "본문으로 건너뛰기",

    "nav.primaryLabel": "주 내비게이션",
    "nav.blog": "Blog",
    "nav.play": "Play",

    "home.name": "정범구",
    "home.intro":
      "2016년부터 소프트웨어를 개발해 왔습니다. 기술 기록과 직접 만든 작은 도구, 게임을 이곳에 모아 둡니다.",
    "home.writingHeading": "Writing",
    "home.playHeading": "Play",
    "home.viewAll": "전체 보기",
    "home.viewAllWriting": "글 전체 보기",
    "home.viewAllPlay": "게임 전체 보기",
    "home.openApp": "열기",
    "home.emptyPlay": "곧 첫 번째 실험작이 올라옵니다.",

    "sr.social.linkedin": "imhonglu의 링크드인 프로필로 이동하기",
    "sr.social.github": "imhonglu의 깃허브 프로필로 이동하기",
    "sr.social.rss": "RSS 피드 구독하기",

    "languageSelect.accessibleLabel": "언어 선택",

    "themeSelect.accessibleLabel": "테마 선택",
    "themeSelect.dark": "어두운",
    "themeSelect.light": "밝은",
    "themeSelect.auto": "자동",

    "blog.title": "Blog",
    "blog.description": "TypeScript, 타입 시스템, 그리고 개발자 경험 이야기",
    "blog.lastUpdatedOn": "마지막 업데이트",
    "blog.tableOfContents": "목차",
    "blog.overview": "개요",
    "blog.empty": "아직 공개된 글이 없습니다.",

    "play.title": "Play",
    "play.description": "브라우저에서 바로 열어 볼 수 있는 웹게임과 작은 실험",
    "play.empty": "아직 공개된 프로젝트가 없습니다.",

    "appBar.backToHub": "목록",

    "notFound.title": "페이지를 찾을 수 없습니다",
    "notFound.heading": "404",
    "notFound.description": "요청하신 페이지가 존재하지 않거나 이동되었습니다.",
    "notFound.backHome": "홈으로 돌아가기",
  },
  en: {
    title: "imhonglu",
    description: "Engineering notes, tools, and interactive experiments by Jung Beom-Ku",

    "a11y.skipToContent": "Skip to content",

    "nav.primaryLabel": "Primary navigation",
    "nav.blog": "Blog",
    "nav.play": "Play",

    "home.name": "Jung Beom-Ku",
    "home.intro":
      "Building software since 2016. A home for technical writing, small tools, and interactive experiments.",
    "home.writingHeading": "Writing",
    "home.playHeading": "Play",
    "home.viewAll": "View all",
    "home.viewAllWriting": "View all writing",
    "home.viewAllPlay": "View all games",
    "home.openApp": "Open",
    "home.emptyPlay": "First interactive experiment coming soon.",

    "sr.social.linkedin": "Go to imhonglu's LinkedIn profile",
    "sr.social.github": "Go to imhonglu's GitHub profile",
    "sr.social.rss": "Subscribe to RSS feed",

    "languageSelect.accessibleLabel": "Language Select",

    "themeSelect.accessibleLabel": "Theme Select",
    "themeSelect.dark": "Dark",
    "themeSelect.light": "Light",
    "themeSelect.auto": "Auto",

    "blog.title": "Blog",
    "blog.description": "Writing about TypeScript, Type Systems, and Developer Experience",
    "blog.lastUpdatedOn": "Last updated on",
    "blog.tableOfContents": "Table of Contents",
    "blog.overview": "Overview",
    "blog.empty": "No published posts yet.",

    "play.title": "Play",
    "play.description": "Browser-native web games and interactive experiments",
    "play.empty": "No published experiments yet.",

    "appBar.backToHub": "All",

    "notFound.title": "Page Not Found",
    "notFound.heading": "404",
    "notFound.description": "The page you are looking for does not exist or has been moved.",
    "notFound.backHome": "Back to home",
  },
} as const satisfies Record<Locale, Record<string, string>>;
