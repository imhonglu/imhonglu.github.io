import type { ResolvedTheme, ThemeController } from "../../../shell/theme/theme-controller";
import { getThemeController } from "../../../shell/theme/theme-controller";

/** 댓글을 표시할 문서와 테마를 구독할 컨트롤러를 지정합니다. */
export interface MountGiscusOptions {
  readonly document?: Document;
  readonly controller?: Pick<ThemeController, "getState" | "subscribe">;
}

/** 현재 글의 Giscus 프레임에 실제 적용된 테마를 전달합니다. */
function postGiscusTheme(container: HTMLElement, theme: ResolvedTheme) {
  container
    .querySelector<HTMLIFrameElement>("iframe.giscus-frame")
    ?.contentWindow?.postMessage({ giscus: { setConfig: { theme } } }, "https://giscus.app");
}

/** 글에 Giscus를 한 번 삽입하고 테마 동기화를 종료할 함수를 반환합니다. */
export function mountGiscus(options: MountGiscusOptions = {}): () => void {
  const doc = options.document ?? document;
  const container = doc.querySelector<HTMLElement>(".giscus");
  const { giscusTerm, giscusLang } = container?.dataset ?? {};
  if (!container || !giscusTerm || !giscusLang) {
    return () => {};
  }

  const controller = options.controller ?? getThemeController();
  if (!container.querySelector("script, iframe")) {
    const script = doc.createElement("script");
    script.src = "https://giscus.app/client.js";
    script.crossOrigin = "anonymous";
    script.async = true;
    Object.assign(script.dataset, {
      repo: "imhonglu/imhonglu.github.io",
      repoId: "R_kgDONyKRuw",
      category: "Blog",
      categoryId: "DIC_kwDONyKRu84CmvMP",
      mapping: "specific",
      term: giscusTerm,
      strict: "0",
      reactionsEnabled: "1",
      emitMetadata: "0",
      inputPosition: "top",
      theme: controller.getState().resolved,
      lang: giscusLang,
      loading: "lazy",
    });
    container.append(script);
  }

  const abort = new AbortController();
  const unsubscribe = controller.subscribe(({ resolved }) => postGiscusTheme(container, resolved), {
    immediate: false,
  });
  const handleFrameLoad = (event: Event) => {
    if (event.target === container.querySelector("iframe.giscus-frame")) {
      postGiscusTheme(container, controller.getState().resolved);
    }
  };
  container.addEventListener("load", handleFrameLoad, { capture: true, signal: abort.signal });

  return () => {
    if (abort.signal.aborted) {
      return;
    }

    abort.abort();
    unsubscribe();
  };
}
