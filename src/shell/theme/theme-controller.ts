/** 사용자가 선택한 테마입니다. 자동 모드는 시스템 색상 설정을 따릅니다. */
export type Theme = "auto" | "dark" | "light";

/** 문서에 실제로 적용하는 테마입니다. */
export type ResolvedTheme = "dark" | "light";

/** 사용자 선택과 시스템 색상 설정을 반영한 테마 상태입니다. */
export interface ThemeState {
  readonly preference: Theme;
  readonly resolved: ResolvedTheme;
}

/** 문서와 함께 갱신할 테마 상태를 받습니다. */
export type ThemeChangeListener = (state: ThemeState) => void;

declare global {
  interface Window {
    __themePreference?: Theme;
    __isThemeStorageWritable?: boolean;
  }
}

/** 브라우저와 테스트 환경에서 공통으로 사용하는 이벤트 등록 계약입니다. */
interface ThemeEventTarget {
  addEventListener(type: string, listener: (event: object) => void): void;
  removeEventListener(type: string, listener: (event: object) => void): void;
}

interface ThemeDocument extends ThemeEventTarget {
  readonly documentElement: Pick<HTMLElement, "dataset">;
}

interface ThemeMediaQuery extends ThemeEventTarget {
  readonly matches: boolean;
}

interface ThemeWindow
  extends ThemeEventTarget, Pick<Window, "__themePreference" | "__isThemeStorageWritable"> {
  readonly document: ThemeDocument;
  readonly localStorage: Pick<Storage, "getItem" | "setItem">;
  matchMedia(query: string): ThemeMediaQuery;
}

/** 생략한 기능은 지정한 창이나 현재 브라우저 창에서 가져옵니다. */
export interface ThemeControllerEnvironment {
  readonly window?: ThemeWindow;
  readonly document?: ThemeDocument;
  readonly storage?: ThemeWindow["localStorage"];
  readonly matchMedia?: ThemeWindow["matchMedia"];
}

const storageKey = "theme";
const lightQuery = "(prefers-color-scheme: light)";

/** 테마 선택을 저장하고 문서와 구독자를 같은 상태로 갱신합니다. */
export class ThemeController {
  readonly #env: ThemeControllerEnvironment;
  readonly #listeners = new Set<ThemeChangeListener>();
  #applyGeneration = 0;
  #mediaQuery?: ThemeMediaQuery;

  /** 브라우저 자원은 테마를 조회하거나 구독할 때 처음 사용합니다. */
  constructor(env: ThemeControllerEnvironment = {}) {
    this.#env = env;
  }

  /** 저장소와 선택기에서 읽은 값 중 명시적인 테마 이외의 값은 자동 모드로 해석합니다. */
  static parse(value: string | null): Theme {
    return value === "dark" || value === "light" ? value : "auto";
  }

  get #window(): ThemeWindow {
    return this.#env.window ?? window;
  }

  get #document() {
    return this.#env.document ?? this.#window.document;
  }

  get #storage() {
    return this.#env.storage ?? this.#window.localStorage;
  }

  get #prefersLight() {
    return (this.#mediaQuery ??=
      this.#env.matchMedia?.(lightQuery) ?? this.#window.matchMedia(lightQuery));
  }

  /** 저장소를 사용할 수 없으면 초기 렌더링 스크립트와 공유하는 메모리 값을 유지합니다. */
  getState(): ThemeState {
    const target = this.#window;
    if (target.__isThemeStorageWritable !== false) {
      try {
        target.__themePreference = ThemeController.parse(this.#storage.getItem(storageKey));
      } catch {
        // 일시적인 읽기 오류일 수 있으므로 메모리 값을 유지하고 다음 조회 때 다시 읽습니다.
      }
    }

    return this.#resolve(target.__themePreference ?? "auto");
  }

  /** 선택을 저장하고 저장에 실패해도 현재 창에는 새 테마를 적용합니다. */
  setTheme(theme: Theme): ThemeState {
    const target = this.#window;
    target.__themePreference = theme;
    try {
      this.#storage.setItem(storageKey, theme === "auto" ? "" : theme);
      target.__isThemeStorageWritable = true;
    } catch {
      target.__isThemeStorageWritable = false;
    }

    return this.#apply(this.#resolve(theme));
  }

  /** 저장된 선택과 시스템 설정을 다시 읽어 문서와 모든 구독자에게 반영합니다. */
  sync(): ThemeState {
    return this.#apply(this.getState());
  }

  /** 기본적으로 현재 상태를 즉시 전달하고 마지막 구독 해제 시 전역 이벤트 감시를 끝냅니다. */
  subscribe(listener: ThemeChangeListener, options?: { readonly immediate?: boolean }): () => void {
    const notify: ThemeChangeListener = (state) => {
      try {
        listener(state);
      } catch {
        // 한 구독자의 오류가 다른 구독자의 갱신이나 구독 해제를 막지 않도록 합니다.
      }
    };
    const isFirst = this.#listeners.size === 0;
    this.#listeners.add(notify);

    if (isFirst) {
      this.#window.addEventListener("storage", this.#handleStorage);
      this.#window.addEventListener("pageshow", this.#handlePageLoad);
      this.#document.addEventListener("astro:page-load", this.#handlePageLoad);
      this.#prefersLight.addEventListener("change", this.#handleColorSchemeChange);
    }

    if (options?.immediate !== false) {
      if (isFirst) {
        this.sync();
      } else {
        notify(this.getState());
      }
    }

    return () => {
      if (!this.#listeners.delete(notify) || this.#listeners.size !== 0) {
        return;
      }

      this.#window.removeEventListener("storage", this.#handleStorage);
      this.#window.removeEventListener("pageshow", this.#handlePageLoad);
      this.#document.removeEventListener("astro:page-load", this.#handlePageLoad);
      this.#prefersLight.removeEventListener("change", this.#handleColorSchemeChange);
    };
  }

  #resolve(preference: Theme): ThemeState {
    const resolved =
      preference === "auto" ? (this.#prefersLight.matches ? "light" : "dark") : preference;
    return { preference, resolved };
  }

  #apply(state: ThemeState) {
    this.#applyGeneration += 1;
    const generation = this.#applyGeneration;
    this.#document.documentElement.dataset.theme = state.resolved;
    // 알림 도중 다시 구독하면 새 구독의 초기 알림만 받도록 합니다.
    const subscribers = [...this.#listeners];
    for (const notify of subscribers) {
      // 구독자가 새 상태를 적용했다면 이전 상태의 알림을 중단합니다.
      if (generation !== this.#applyGeneration) {
        break;
      }
      if (this.#listeners.has(notify)) {
        notify(state);
      }
    }
    return state;
  }

  readonly #handleStorage = (event: object) => {
    if ("key" in event && (event.key === null || event.key === storageKey)) {
      this.sync();
    }
  };

  readonly #handlePageLoad = () => {
    this.sync();
  };

  readonly #handleColorSchemeChange = () => {
    const state = this.getState();
    if (state.preference === "auto") {
      this.#apply(state);
    }
  };
}

let controller: ThemeController | undefined;

/** 현재 브라우저에서 공유할 테마 컨트롤러를 처음 요청할 때 생성합니다. */
export function getThemeController(): ThemeController {
  return (controller ??= new ThemeController());
}
