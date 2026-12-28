/// <reference types="astro/client" />

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

import { transform } from "@astrojs/compiler-rs";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { type Element, Window } from "happy-dom";
import ts from "typescript";
import { expect, onTestFinished, test, vi } from "vitest";

type AstroComponent = Parameters<AstroContainer["renderToString"]>[0];
const { "./theme-select.astro": ThemeSelect } = import.meta.glob<AstroComponent>(
  "./theme-select.astro",
  { eager: true, import: "default" },
);
const container = await AstroContainer.create();
const html = await container.renderToString(ThemeSelect);
const component = new URL("./theme-select.astro", import.meta.url);
const [script] = transform(readFileSync(component, "utf8")).scripts;
expect.assert(script.type === "inline" && script.code);
const { outputText } = ts.transpileModule(script.code, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
});

/** 저장된 테마와 두 선택기가 있는 문서에서 실제 컴포넌트 스크립트를 실행합니다. */
function mountThemeSelects() {
  const window = new Window();
  onTestFinished(() => window.happyDOM.close());
  const { document, localStorage } = window;
  const prefersLight = window.matchMedia("(prefers-color-scheme: light)");
  localStorage.setItem("theme", "dark");
  document.body.innerHTML = html.repeat(2);

  runInNewContext(outputText, {
    exports: {},
    require: createRequire(component),
    window,
    document,
    localStorage,
    matchMedia: () => prefersLight,
    HTMLElement: window.HTMLElement,
    HTMLIFrameElement: window.HTMLIFrameElement,
    customElements: window.customElements,
  });

  const [first, second] = document.querySelectorAll("theme-select");
  expect.assert(first && second);
  return { window, document, localStorage, prefersLight, first, second };
}

/** 선택한 테마의 아이콘만 표시되는지 확인합니다. */
function expectSelection(host: Element, theme: string) {
  expect(host.querySelector("select")?.value).toBe(theme);
  const visible = host.querySelectorAll("[data-theme-icon]:not(.hidden)");
  expect(Array.from(visible, (icon) => icon.getAttribute("data-theme-icon"))).toEqual([theme]);
}

test("연결된 두 선택기의 값과 아이콘에 저장된 테마를 반영한다", () => {
  const { document, first, second } = mountThemeSelects();

  expect(document.documentElement.dataset.theme).toBe("dark");
  expectSelection(first, "dark");
  expectSelection(second, "dark");
});

test("한 선택기에서 테마를 바꾸면 문서와 저장소, 두 선택기를 함께 갱신한다", () => {
  const { window, document, localStorage, first, second } = mountThemeSelects();
  const select = first.querySelector("select");
  expect.assert(select);

  select.value = "light";
  select.dispatchEvent(new window.Event("change"));

  expect(document.documentElement.dataset.theme).toBe("light");
  expect(localStorage.getItem("theme")).toBe("light");
  expectSelection(first, "light");
  expectSelection(second, "light");
});

test("저장소 변경을 연결된 선택기의 값과 아이콘에만 반영한다", () => {
  const { window, document, localStorage, first, second } = mountThemeSelects();
  const changeStorage = (newValue: string) => {
    localStorage.setItem("theme", newValue);
    window.dispatchEvent(new window.StorageEvent("storage", { key: "theme", newValue }));
  };

  changeStorage("light");
  expect(document.documentElement.dataset.theme).toBe("light");
  expectSelection(first, "light");
  expectSelection(second, "light");

  first.remove();
  changeStorage("");
  expectSelection(first, "light");
  expectSelection(second, "auto");
});

test("마지막 선택기까지 제거하면 전역 이벤트가 문서 테마를 바꾸지 않는다", () => {
  const { window, document, localStorage, prefersLight, first, second } = mountThemeSelects();
  localStorage.setItem("theme", "light");
  window.dispatchEvent(new window.Event("pageshow"));
  expect(document.documentElement.dataset.theme).toBe("light");
  expectSelection(first, "light");
  expectSelection(second, "light");

  const frame = document.createElement("iframe");
  frame.className = "giscus-frame";
  document.body.append(frame);
  const postMessage = vi.fn<typeof window.postMessage>();
  Object.defineProperty(frame, "contentWindow", { value: { postMessage } });
  frame.dispatchEvent(new window.Event("load"));
  expect(postMessage).toHaveBeenCalledWith(
    { giscus: { setConfig: { theme: "light" } } },
    "https://giscus.app",
  );

  localStorage.removeItem("theme");
  using matches = vi.spyOn(prefersLight, "matches", "get").mockReturnValue(true);
  window.dispatchEvent(new window.Event("pageshow"));
  expect(document.documentElement.dataset.theme).toBe("light");
  expectSelection(second, "auto");
  matches.mockReturnValue(false);
  prefersLight.dispatchEvent(new window.Event("change"));
  expect(document.documentElement.dataset.theme).toBe("dark");
  expectSelection(second, "auto");

  postMessage.mockClear();
  first.remove();
  second.remove();

  localStorage.setItem("theme", "light");
  window.dispatchEvent(new window.StorageEvent("storage", { key: "theme", newValue: "light" }));
  window.dispatchEvent(new window.Event("pageshow"));
  document.dispatchEvent(new window.Event("astro:page-load"));
  frame.dispatchEvent(new window.Event("load"));
  expect(document.documentElement.dataset.theme).toBe("dark");
  expectSelection(second, "auto");

  localStorage.removeItem("theme");
  matches.mockReturnValue(true);
  prefersLight.dispatchEvent(new window.Event("change"));
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(postMessage).not.toHaveBeenCalled();
});
