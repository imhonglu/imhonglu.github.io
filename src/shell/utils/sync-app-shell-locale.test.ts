/// <reference types="astro/client" />

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

import { transform } from "@astrojs/compiler-rs";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import ts from "typescript";
import { expect, onTestFinished, test, vi } from "vitest";

import * as localeUrl from "../../i18n/utils/resolve-locale-url";
import { ThemeController } from "../theme/theme-controller";
import { syncAppShellLocale } from "./sync-app-shell-locale";

type AstroComponent = Parameters<AstroContainer["renderToString"]>[0];
const components = import.meta.glob<AstroComponent>(
  ["../components/theme-select.astro", "../components/language-select.astro"],
  { eager: true, import: "default" },
);
const container = await AstroContainer.create();
const markup = await Promise.all(
  Object.values(components).map((component) =>
    container.renderToString(component, { props: { isCompactOnMobile: true } }),
  ),
);
const header = '<a data-app-home href="/en/"></a>' + markup.join("").repeat(2);

/** 사례마다 문서와 커스텀 엘리먼트 등록을 격리합니다. */
function createWindow() {
  const window = new Window({ url: "https://example.com/en/games/holdem/" });
  onTestFinished(() => window.happyDOM.close());
  vi.stubGlobal("document", window.document);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  return window;
}

/** 서버가 렌더링한 두 종류의 선택기에 실제 클라이언트 스크립트를 연결합니다. */
function upgradeSelects(window: Window) {
  const controller = new ThemeController({ window });
  for (const path of Object.keys(components)) {
    const component = new URL(path, import.meta.url);
    const [script] = transform(readFileSync(component, "utf8")).scripts;
    expect.assert(script.type === "inline" && script.code);
    const { outputText } = ts.transpileModule(script.code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
    });
    const require = createRequire(component);
    runInNewContext(outputText, {
      exports: {},
      require(id: string) {
        if (id === "../theme/theme-controller") {
          return { ThemeController, getThemeController: () => controller };
        }
        if (id === "../../i18n/utils/resolve-locale-url") {
          return localeUrl;
        }
        return require(id);
      },
      window,
      document,
      URL,
      CustomEvent: window.CustomEvent,
      HTMLElement: window.HTMLElement,
      customElements: window.customElements,
    });
  }
}

test("한국어와 영어로 전환할 때 홈 링크와 모든 선택기의 문구를 갱신한다", () => {
  const window = createWindow();
  document.body.innerHTML = header;
  upgradeSelects(window);
  const home = document.querySelector("a[data-app-home]");
  const texts = (selector: string) =>
    Array.from(document.querySelectorAll(selector), (element) => element.textContent);

  syncAppShellLocale("ko", document);

  expect(home?.getAttribute("href")).toBe("/ko/");
  expect(texts("theme-select span.sr-only")).toEqual(["테마 선택", "테마 선택"]);
  expect(texts('theme-select option[value="dark"]')).toEqual(["어두운", "어두운"]);
  expect(texts('theme-select option[value="light"]')).toEqual(["밝은", "밝은"]);
  expect(texts('theme-select option[value="auto"]')).toEqual(["자동", "자동"]);
  expect(texts("language-select span.sr-only")).toEqual(["언어 선택", "언어 선택"]);

  syncAppShellLocale("en", document);

  expect(home?.getAttribute("href")).toBe("/en/");
  expect(texts("theme-select span.sr-only")).toEqual(["Theme Select", "Theme Select"]);
  expect(texts('theme-select option[value="dark"]')).toEqual(["Dark", "Dark"]);
  expect(texts('theme-select option[value="light"]')).toEqual(["Light", "Light"]);
  expect(texts('theme-select option[value="auto"]')).toEqual(["Auto", "Auto"]);
  expect(texts("language-select span.sr-only")).toEqual(["Language Select", "Language Select"]);
});

test("locale-change 취소 후 이전 언어로 동기화하면 선택 상태와 레이블을 복원한다", () => {
  const window = createWindow();
  document.body.innerHTML = header;
  upgradeSelects(window);
  const language = window.document.querySelector("language-select");
  const select = language?.querySelector("select");
  expect.assert(language && select);
  const selectedValues = () =>
    Array.from(select.querySelectorAll("option[selected]"), (option) =>
      option.getAttribute("value"),
    );
  const label = language.querySelector("span.sr-only");
  expect(select.value).toBe("en");
  language.addEventListener(
    "locale-change",
    (event) => {
      event.preventDefault();
      syncAppShellLocale("ko", document);
    },
    { once: true },
  );

  select.value = "ko";
  select.dispatchEvent(new window.Event("change"));

  expect(select.value).toBe("ko");
  expect(selectedValues()).toEqual(["ko"]);
  expect(select.title).toBe("한국어");
  expect(label?.textContent).toBe("언어 선택");

  syncAppShellLocale("en", document);

  expect(select.value).toBe("en");
  expect(selectedValues()).toEqual(["en"]);
  expect(select.title).toBe("English");
  expect(label?.textContent).toBe("Language Select");
});

test("locale-change 처리 중 주소 갱신이 실패해 이전 언어로 복원해도 선택 상태와 레이블을 유지한다", () => {
  const window = createWindow();
  document.body.innerHTML = header;
  upgradeSelects(window);
  const language = window.document.querySelector("language-select");
  const select = language?.querySelector("select");
  expect.assert(language && select);
  const selectedValues = () =>
    Array.from(select.querySelectorAll("option[selected]"), (option) =>
      option.getAttribute("value"),
    );
  const label = language.querySelector("span.sr-only");

  language.addEventListener(
    "locale-change",
    (event) => {
      event.preventDefault();
      // history.replaceState 실패 직후 holdem-page.astro의 catch 복원 경로를 재현합니다.
      syncAppShellLocale("en", document);
    },
    { once: true },
  );

  select.value = "ko";
  select.dispatchEvent(new window.Event("change"));

  expect(select.value).toBe("en");
  expect(selectedValues()).toEqual(["en"]);
  expect(select.title).toBe("English");
  expect(label?.textContent).toBe("Language Select");
});

test("업그레이드 전에는 선택기 문구를 유지하고 홈 링크만 갱신한다", () => {
  createWindow();
  document.body.innerHTML = header;
  const theme = document.querySelector("theme-select");
  const language = document.querySelector("language-select");
  expect.assert(theme && language);
  // 첫 번째 쌍은 같은 이름의 속성만 있고 두 번째 쌍은 속성도 없습니다.
  Object.assign(theme, { setLabels: null });
  Object.assign(language, { setLocale: null });
  const before = document.body.textContent;

  syncAppShellLocale("ko", document);

  expect(document.querySelector("a[data-app-home]")?.getAttribute("href")).toBe("/ko/");
  expect(document.body.textContent).toBe(before);
});

test("홈 링크와 선택기가 없는 문서도 안전하게 처리한다", () => {
  createWindow();
  expect(() => syncAppShellLocale("ko")).not.toThrow();
});
