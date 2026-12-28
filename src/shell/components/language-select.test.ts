/// <reference types="astro/client" />

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

import { transform } from "@astrojs/compiler-rs";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import ts from "typescript";
import { expect, onTestFinished, test } from "vitest";

import { DEFAULT_LOCALE, LANGUAGES } from "../../i18n/consts";
import * as localeUrl from "../../i18n/utils/resolve-locale-url";

type AstroComponent = Parameters<AstroContainer["renderToString"]>[0];
const { "./language-select.astro": LanguageSelect } = import.meta.glob<AstroComponent>(
  "./language-select.astro",
  { eager: true, import: "default" },
);
const container = await AstroContainer.create();
const component = new URL("./language-select.astro", import.meta.url);
const [script] = transform(readFileSync(component, "utf8")).scripts;
expect.assert(script.type === "inline" && script.code);
const { outputText } = ts.transpileModule(script.code, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
});
const require = createRequire(component);

/** 서버가 렌더링한 언어 선택기를 새 창에 연결하고 클라이언트 스크립트를 실행합니다. */
async function mountLanguageSelect(isCompactOnMobile: boolean) {
  const window = new Window({ url: "https://example.com/en/" });
  onTestFinished(() => window.happyDOM.close());
  const { document } = window;
  document.body.innerHTML = await container.renderToString(LanguageSelect, {
    props: { isCompactOnMobile },
  });

  runInNewContext(outputText, {
    exports: {},
    // 확장자를 생략한 TypeScript 모듈은 Vite가 해석한 원본을 사용합니다.
    require: (id: string) =>
      id === "../../i18n/utils/resolve-locale-url" ? localeUrl : require(id),
    window,
    document,
    URL,
    CustomEvent: window.CustomEvent,
    HTMLElement: window.HTMLElement,
    customElements: window.customElements,
  });

  const select = document.querySelector("select");
  expect.assert(select);
  return { window, select };
}

test.each([true, false])(
  "각 옵션에 언어 코드를 표시하고 모바일 축약 모드에서만 title을 설정한다 (축약=%s)",
  async (isCompactOnMobile) => {
    const { select } = await mountLanguageSelect(isCompactOnMobile);

    expect(select.options).toHaveLength(Object.keys(LANGUAGES).length);
    for (const code of Object.keys(LANGUAGES)) {
      expect(select.querySelector(`option[value="${code}"]`)?.getAttribute("lang")).toBe(code);
    }
    expect(select.getAttribute("title")).toBe(isCompactOnMobile ? LANGUAGES[DEFAULT_LOCALE] : null);
  },
);

test("locale-change를 취소하면 새 언어에 맞춰 selected 속성과 title을 갱신한다", async () => {
  const { window, select } = await mountLanguageSelect(true);
  const { document } = window;
  window.history.replaceState(null, "", "/en/games/holdem/?mode=solo#table");
  let detail: unknown;
  let isCanceled = false;
  document.addEventListener(
    "locale-change",
    (event) => {
      if (event instanceof window.CustomEvent) {
        detail = event.detail;
      }
      event.preventDefault();
      isCanceled = event.defaultPrevented;
    },
    { once: true },
  );
  expect(select.value).toBe("en");

  select.value = "ko";
  select.dispatchEvent(new window.Event("change"));

  expect(detail).toEqual({ locale: "ko", url: "/ko/games/holdem/?mode=solo#table" });
  expect(isCanceled).toBe(true);
  expect(select.value).toBe("ko");
  const selected = select.querySelectorAll("option[selected]");
  expect(Array.from(selected, (option) => option.getAttribute("value"))).toEqual(["ko"]);
  expect(select.title).toBe(LANGUAGES.ko);
  expect(window.location.pathname).toBe("/en/games/holdem/");
});

test("페이지가 캐시에서 복원될 때만 마크업의 선택 위치로 돌아간다", async () => {
  const { window, select } = await mountLanguageSelect(false);
  const initialIndex = select.selectedIndex;
  select.value = "ko";
  const changedIndex = select.selectedIndex;
  expect(changedIndex).not.toBe(initialIndex);

  // happy-dom의 PageTransitionEvent에는 persisted가 없어 직접 지정합니다.
  window.dispatchEvent(Object.assign(new window.Event("pageshow"), { persisted: false }));
  expect(select.selectedIndex).toBe(changedIndex);
  window.dispatchEvent(Object.assign(new window.Event("pageshow"), { persisted: true }));
  expect(select.selectedIndex).toBe(initialIndex);
});
