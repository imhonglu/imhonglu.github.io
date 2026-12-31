// @vitest-environment happy-dom
// 외부 스크립트를 실행하지 않고 삽입만 검증하도록 로드 차단을 성공으로 처리합니다.
// https://github.com/capricorn86/happy-dom/wiki/Settings
// @vitest-environment-options {"settings":{"handleDisabledFileLoadingAsSuccess":true}}
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";

import { transform } from "@astrojs/compiler-rs";
import ts from "typescript";
import { expect, onTestFinished, test, vi } from "vitest";

import { getThemeController, ThemeController } from "../../../shell/theme/theme-controller";
import { mountGiscus } from "./mount-giscus";

const layout = resolve(import.meta.dirname, "../layouts/blog-post.astro");
const [script] = transform(readFileSync(layout, "utf8")).scripts;
expect.assert(script.type === "inline" && script.code);
const { outputText } = ts.transpileModule(script.code, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
});
const require = createRequire(layout);

/** 댓글을 표시할 글을 준비하고 테스트에서 변경한 테마를 정리합니다. */
function createContainer(view: Window = window) {
  const { document, localStorage } = view;
  const container = document.createElement("div");
  container.className = "giscus";
  container.dataset.giscusTerm = "blog/first-post";
  container.dataset.giscusLang = "ko";
  document.body.append(container);
  onTestFinished(() => {
    container.remove();
    localStorage.removeItem("theme");
    delete view.__themePreference;
    delete view.__isThemeStorageWritable;
    delete document.documentElement.dataset.theme;
  });
  return container;
}

/** 외부 페이지를 로드하지 않고 프레임에 전달된 메시지를 기록합니다. */
function appendFrame(container: HTMLElement) {
  const frame = container.ownerDocument.createElement("iframe");
  frame.className = "giscus-frame";
  frame.srcdoc = "";
  container.append(frame);
  onTestFinished(() => frame.remove());
  expect.assert(frame.contentWindow);
  const postMessage = vi.spyOn(frame.contentWindow, "postMessage").mockImplementation(() => {});
  onTestFinished(() => {
    postMessage.mockRestore();
  });
  return { frame, postMessage };
}

/** 글마다 독립된 창에서 실제 레이아웃 스크립트와 테마 컨트롤러를 연결합니다. */
function mountBlogPost() {
  const page = document.createElement("iframe");
  page.srcdoc = "";
  document.body.append(page);
  onTestFinished(() => page.remove());
  const view = page.contentWindow;
  expect.assert(view);
  const doc = view.document;
  const controller = new ThemeController({ window: view });
  const container = createContainer(view);
  const { frame, postMessage } = appendFrame(container);
  runInNewContext(outputText, {
    exports: {},
    require: (id: string) =>
      id === "../utils/mount-giscus"
        ? { mountGiscus: () => mountGiscus({ document: doc, controller }) }
        : require(id),
    window: view,
    document: doc,
  });
  onTestFinished(() => {
    doc.dispatchEvent(new Event("astro:before-swap"));
  });
  doc.dispatchEvent(new Event("astro:page-load"));
  return { view, container, controller, frame, postMessage };
}

test.each([
  ["컨테이너", ""],
  ["글 식별자", '<div class="giscus" data-giscus-lang="ko"></div>'],
  ["언어", '<div class="giscus" data-giscus-term="blog/first-post"></div>'],
])("%s 정보가 없으면 스크립트를 삽입하거나 테마를 구독하지 않는다", (_, html) => {
  const doc = document.implementation.createHTMLDocument();
  doc.body.innerHTML = html;
  const controller = new ThemeController({ document: doc });
  using subscribe = vi.spyOn(controller, "subscribe");

  const dispose = mountGiscus({ document: doc, controller });
  onTestFinished(dispose);

  expect(doc.querySelector("script")).toBeNull();
  expect(subscribe).not.toHaveBeenCalled();
});

test("저장된 테마와 글 설정으로 스크립트를 한 번만 삽입하고 다시 마운트해도 테마를 전달한다", () => {
  const container = createContainer();
  localStorage.setItem("theme", "dark");
  const dispose = mountGiscus();
  onTestFinished(dispose);
  const script = container.querySelector("script");
  expect.assert(script);
  expect(script.src).toBe("https://giscus.app/client.js");
  expect(script.crossOrigin).toBe("anonymous");
  expect(script.async).toBe(true);
  expect(script.dataset).toMatchObject({
    repo: "imhonglu/imhonglu.github.io",
    repoId: "R_kgDONyKRuw",
    category: "Blog",
    categoryId: "DIC_kwDONyKRu84CmvMP",
    mapping: "specific",
    term: "blog/first-post",
    strict: "0",
    reactionsEnabled: "1",
    emitMetadata: "0",
    inputPosition: "top",
    theme: "dark",
    lang: "ko",
    loading: "lazy",
  });

  dispose();
  onTestFinished(mountGiscus());
  expect(container.querySelectorAll("script")).toHaveLength(1);
  expect(container.querySelector("script")).toBe(script);
  const { postMessage } = appendFrame(container);
  getThemeController().setTheme("light");
  expect(postMessage).toHaveBeenCalledExactlyOnceWith(
    { giscus: { setConfig: { theme: "light" } } },
    "https://giscus.app",
  );
});

test("기존 프레임에는 초기 알림을 생략하고 자동 모드에서 결정한 테마를 보낸다", () => {
  const container = createContainer();
  const { postMessage } = appendFrame(container);
  const prefersLight = window.matchMedia("(prefers-color-scheme: light)");
  using _matches = vi.spyOn(prefersLight, "matches", "get").mockReturnValue(false);
  const controller = new ThemeController({ matchMedia: () => prefersLight });
  controller.setTheme("light");
  onTestFinished(mountGiscus({ controller }));
  expect(container.querySelector("script")).toBeNull();
  expect(postMessage).not.toHaveBeenCalled();

  controller.setTheme("auto");
  expect(postMessage).toHaveBeenCalledExactlyOnceWith(
    { giscus: { setConfig: { theme: "dark" } } },
    "https://giscus.app",
  );
});

test("컨테이너 안의 Giscus 프레임이 로드될 때만 최신 테마를 보낸다", () => {
  const container = createContainer();
  localStorage.setItem("theme", "dark");
  onTestFinished(mountGiscus());
  const { frame, postMessage } = appendFrame(container);
  const outside = appendFrame(document.body);
  const other = document.createElement("iframe");
  other.srcdoc = "";
  container.append(other);

  outside.frame.dispatchEvent(new Event("load"));
  other.dispatchEvent(new Event("load"));
  expect(outside.postMessage).not.toHaveBeenCalled();
  expect(postMessage).not.toHaveBeenCalled();

  localStorage.setItem("theme", "light");
  frame.dispatchEvent(new Event("load"));
  expect(postMessage).toHaveBeenCalledExactlyOnceWith(
    { giscus: { setConfig: { theme: "light" } } },
    "https://giscus.app",
  );
});

test("두 번 정리해도 마지막 구독과 프레임 로드 감시가 해제된 상태를 유지한다", () => {
  const container = createContainer();
  const { frame, postMessage } = appendFrame(container);
  const controller = new ThemeController();
  const dispose = mountGiscus({ controller });
  onTestFinished(dispose);
  controller.setTheme("dark");
  expect(postMessage).toHaveBeenCalledTimes(1);
  postMessage.mockClear();

  dispose();
  controller.setTheme("light");
  frame.dispatchEvent(new Event("load"));
  expect(postMessage).not.toHaveBeenCalled();

  dispose();
  controller.setTheme("dark");
  localStorage.setItem("theme", "light");
  window.dispatchEvent(new Event("pageshow"));
  frame.dispatchEvent(new Event("load"));

  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(postMessage).not.toHaveBeenCalled();
});

test("뒤로 가기 캐시에서 복원하면 저장된 테마와 이후 변경, 프레임 로드를 반영한다", () => {
  const { view, controller, frame, postMessage } = mountBlogPost();
  controller.setTheme("light");
  postMessage.mockClear();

  view.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: true }));
  view.localStorage.setItem("theme", "dark");
  view.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
  expect(postMessage).toHaveBeenCalledExactlyOnceWith(
    { giscus: { setConfig: { theme: "dark" } } },
    "https://giscus.app",
  );

  postMessage.mockClear();
  controller.setTheme("light");
  expect(postMessage).toHaveBeenCalledExactlyOnceWith(
    { giscus: { setConfig: { theme: "light" } } },
    "https://giscus.app",
  );

  postMessage.mockClear();
  frame.dispatchEvent(new Event("load"));
  expect(postMessage).toHaveBeenCalledExactlyOnceWith(
    { giscus: { setConfig: { theme: "light" } } },
    "https://giscus.app",
  );
});

test("Astro가 페이지를 교체하기 전에 구독을 해제하고 다음 페이지 로드에서 다시 구독한다", () => {
  const { view, container, controller, frame, postMessage } = mountBlogPost();
  controller.setTheme("light");
  expect(postMessage).toHaveBeenCalledTimes(1);
  postMessage.mockClear();

  view.document.dispatchEvent(new Event("astro:before-swap"));
  controller.setTheme("dark");
  frame.dispatchEvent(new Event("load"));
  expect(postMessage).not.toHaveBeenCalled();

  container.remove();
  const next = appendFrame(createContainer(view));
  view.document.dispatchEvent(new Event("astro:page-load"));
  controller.setTheme("light");
  expect(postMessage).not.toHaveBeenCalled();
  expect(next.postMessage).toHaveBeenCalledExactlyOnceWith(
    { giscus: { setConfig: { theme: "light" } } },
    "https://giscus.app",
  );
});

test("캐시에 저장하지 않고 페이지를 떠나면 구독과 프레임 로드 감시를 해제한다", () => {
  const { view, controller, frame, postMessage } = mountBlogPost();
  controller.setTheme("light");
  expect(postMessage).toHaveBeenCalledTimes(1);
  postMessage.mockClear();

  view.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: false }));
  controller.setTheme("dark");
  frame.dispatchEvent(new Event("load"));
  expect(postMessage).not.toHaveBeenCalled();
});
