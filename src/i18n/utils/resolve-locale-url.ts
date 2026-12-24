import { LANGUAGES } from "../consts";

/** 언어 전환 경로에 현재 쿼리와 해시를 유지합니다. 대응하는 페이지가 없으면 홈 경로만 반환합니다. */
export function resolveLocaleUrl(
  currentUrl: URL,
  newLocale: string,
  options?: { readonly isNotFound?: boolean; readonly alternateLocales?: readonly string[] },
): string {
  const home = `/${newLocale}/`;
  const alternateLocales = options?.alternateLocales;
  if (options?.isNotFound === true || (alternateLocales && !alternateLocales.includes(newLocale))) {
    return home;
  }

  const segments = currentUrl.pathname
    .replace(/(?:\/index)?\.html$/, "")
    .split("/")
    .filter(Boolean);

  if (!segments[0] || !Object.hasOwn(LANGUAGES, segments[0])) {
    return home;
  }

  const rest = segments.slice(1).join("/");
  const pathname = rest ? `${home}${rest}/` : home;
  return `${pathname}${currentUrl.search}${currentUrl.hash}`;
}
