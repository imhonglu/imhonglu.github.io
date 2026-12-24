import { LANGUAGES } from "../i18n/consts";
import { SITE_SECTIONS, type SectionId } from "./site-sections";

/** 현재 경로에 해당하는 내비게이션 섹션을 찾습니다. 홈과 미등록 경로에서는 null을 반환합니다. */
export function resolveActiveSection(pathname: string): SectionId | null {
  const segments = pathname
    .replace(/\/+$/, "")
    .replace(/(?:\/index)?\.html$/, "")
    .split("/")
    .filter(Boolean);

  if (segments[0] && Object.hasOwn(LANGUAGES, segments[0])) {
    segments.shift();
  }

  const [first] = segments;
  if (!first || first === "404") {
    return null;
  }

  if (segments.length === 1 && /^\d+$/.test(first)) {
    return "blog";
  }

  return SITE_SECTIONS.find((section) => section.href === `/${first}/`)?.id ?? null;
}
