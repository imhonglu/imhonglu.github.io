import type { Locale } from "../../../i18n/consts";

/** 홀덤 페이지의 초기 렌더링과 언어 전환에 사용하는 언어별 기본 설명입니다. */
export const HOLDEM_PAGE_DESCRIPTIONS = {
  ko: "브라우저에서 바로 플레이하는 2~6인 노리밋 텍사스 홀덤",
  en: "Play 2-to-6 player No-Limit Texas Hold'em directly in your browser",
} satisfies Record<Locale, string>;
