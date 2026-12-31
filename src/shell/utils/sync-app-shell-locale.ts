import type { Locale } from "../../i18n/consts";
import { UI } from "../../i18n/consts";
import type { ResolvedTheme } from "../theme/theme-controller";

/** 각 테마와 자동 모드에 표시할 문구, 테마 선택기의 접근성 레이블입니다. */
export interface ThemeSelectLabels extends Readonly<Record<ResolvedTheme, string>> {
  readonly accessibleLabel: string;
  readonly auto: string;
}

interface ThemeSelect extends Element {
  setLabels(labels: ThemeSelectLabels): void;
}

interface LanguageSelect extends Element {
  setLocale(locale: string, label: string): void;
}

function hasSetLabels(element: Element): element is ThemeSelect {
  return "setLabels" in element && typeof element.setLabels === "function";
}

function hasSetLocale(element: Element): element is LanguageSelect {
  return "setLocale" in element && typeof element.setLocale === "function";
}

/** 앱의 언어에 맞춰 홈 링크와 선택기 문구, 언어 선택 상태를 갱신합니다. */
export function syncAppShellLocale(locale: Locale, root: ParentNode = document): void {
  const labels = UI[locale];
  root.querySelector("a[data-app-home]")?.setAttribute("href", `/${locale}/`);

  for (const element of root.querySelectorAll("theme-select")) {
    if (hasSetLabels(element)) {
      element.setLabels({
        accessibleLabel: labels["themeSelect.accessibleLabel"],
        dark: labels["themeSelect.dark"],
        light: labels["themeSelect.light"],
        auto: labels["themeSelect.auto"],
      });
    }
  }

  for (const element of root.querySelectorAll("language-select")) {
    if (hasSetLocale(element)) {
      element.setLocale(locale, labels["languageSelect.accessibleLabel"]);
    }
  }
}
