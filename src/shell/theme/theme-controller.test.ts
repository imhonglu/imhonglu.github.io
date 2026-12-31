import { Window } from "happy-dom";
import { expect, onTestFinished, test, vi } from "vitest";

import type { ThemeChangeListener } from "./theme-controller";
import { getThemeController, ThemeController } from "./theme-controller";

/** 테스트별로 창과 저장소, 시스템 색상 설정을 격리합니다. */
function createEnvironment() {
  const window = new Window();
  onTestFinished(() => window.happyDOM.close());
  const { document, localStorage } = window;
  const prefersLight = window.matchMedia("(prefers-color-scheme: light)");
  const controller = new ThemeController({ window, matchMedia: () => prefersLight });
  return { controller, window, document, localStorage, prefersLight };
}

test.each([
  ["dark", "dark"],
  ["light", "light"],
  ["auto", "auto"],
  ["", "auto"],
  [null, "auto"],
  ["Dark", "auto"],
])("저장된 값 %j을 %s 모드로 해석한다", (value, expected) => {
  expect(ThemeController.parse(value)).toBe(expected);
});

test("기본 컨트롤러는 창이 없어도 생성되며 처음 사용할 때 브라우저 환경을 읽는다", () => {
  const controller = getThemeController();
  expect(getThemeController()).toBe(controller);

  const { window, document, localStorage } = createEnvironment();
  vi.stubGlobal("window", window);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  using matchMedia = vi.spyOn(window, "matchMedia");
  localStorage.setItem("theme", "");

  expect(controller.sync().preference).toBe("auto");
  expect(matchMedia).toHaveBeenCalledWith("(prefers-color-scheme: light)");
  expect(controller.setTheme("dark")).toEqual({ preference: "dark", resolved: "dark" });
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(localStorage.getItem("theme")).toBe("dark");
});

test("저장된 선택을 메모리에 읽고 자동 모드는 빈 문자열로 저장한다", () => {
  const { controller, window, document, localStorage, prefersLight } = createEnvironment();
  localStorage.setItem("theme", "dark");
  using matches = vi.spyOn(prefersLight, "matches", "get").mockReturnValue(true);

  expect(controller.getState()).toEqual({ preference: "dark", resolved: "dark" });
  expect(window).toHaveProperty("__themePreference", "dark");
  expect(document.documentElement.dataset.theme).toBeUndefined();

  expect(controller.setTheme("auto")).toEqual({ preference: "auto", resolved: "light" });
  expect(window).toHaveProperty("__themePreference", "auto");
  expect(window).toHaveProperty("__isThemeStorageWritable", true);
  expect(localStorage.getItem("theme")).toBe("");
  expect(document.documentElement.dataset.theme).toBe("light");

  matches.mockReturnValue(false);
  expect(controller.sync()).toEqual({ preference: "auto", resolved: "dark" });
  expect(document.documentElement.dataset.theme).toBe("dark");
});

test("저장소 접근이 차단되면 초기 스크립트와 공유하는 선택을 유지한다", () => {
  const { window, document } = createEnvironment();
  Object.assign(window, { __themePreference: "light" });
  using storage = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new Error("저장소 접근 차단");
  });

  const controller = new ThemeController({ window });
  expect(controller.sync()).toEqual({ preference: "light", resolved: "light" });
  expect(window).not.toHaveProperty("__isThemeStorageWritable");
  expect(document.documentElement.dataset.theme).toBe("light");
  expect(controller.setTheme("dark")).toEqual({ preference: "dark", resolved: "dark" });
  expect(window).toHaveProperty("__isThemeStorageWritable", false);
  expect(window).toHaveProperty("__themePreference", "dark");
  expect(storage).toHaveBeenCalledTimes(2);
});

test("저장소 읽기가 일시적으로 실패하면 메모리 값을 유지하고 다음 동기화에서 최신 값을 읽는다", () => {
  const { window, document, localStorage } = createEnvironment();
  const storage = {
    getItem: vi.fn<Storage["getItem"]>((key) => localStorage.getItem(key)),
    setItem: (key: string, value: string) => localStorage.setItem(key, value),
  };
  const controller = new ThemeController({ window, storage });
  controller.setTheme("dark");
  localStorage.setItem("theme", "light");
  storage.getItem.mockImplementationOnce(() => {
    throw new Error("일시적인 읽기 오류");
  });

  expect(controller.getState()).toEqual({ preference: "dark", resolved: "dark" });
  expect(controller.sync()).toEqual({ preference: "light", resolved: "light" });
  expect(window).toHaveProperty("__isThemeStorageWritable", true);
  expect(window).toHaveProperty("__themePreference", "light");
  expect(document.documentElement.dataset.theme).toBe("light");
});

test("쓰기에 실패하면 이전 저장값을 무시하고 다음 저장 성공부터 다시 읽는다", () => {
  const { window, localStorage, document } = createEnvironment();
  localStorage.setItem("theme", "dark");
  const storage = {
    getItem: (key: string) => localStorage.getItem(key),
    setItem: vi.fn<Storage["setItem"]>((key, value) => localStorage.setItem(key, value)),
  };
  storage.setItem.mockImplementationOnce(() => {
    throw new Error("저장 용량 초과");
  });
  const controller = new ThemeController({ window, storage });
  const listener = vi.fn<ThemeChangeListener>();
  onTestFinished(controller.subscribe(listener));

  controller.setTheme("light");
  expect(window).toHaveProperty("__isThemeStorageWritable", false);
  expect(localStorage.getItem("theme")).toBe("dark");
  expect(listener).toHaveBeenLastCalledWith({ preference: "light", resolved: "light" });
  expect(controller.sync()).toEqual({ preference: "light", resolved: "light" });
  expect(document.documentElement.dataset.theme).toBe("light");

  controller.setTheme("dark");
  expect(window).toHaveProperty("__isThemeStorageWritable", true);
  localStorage.setItem("theme", "light");
  expect(controller.getState().preference).toBe("light");
});

test("첫 구독은 문서를 동기화하고 추가 구독은 새 구독자에게만 현재 상태를 전달한다", () => {
  const { controller, document, localStorage } = createEnvironment();
  localStorage.setItem("theme", "dark");
  const first = vi.fn<ThemeChangeListener>();
  const second = vi.fn<ThemeChangeListener>();
  onTestFinished(controller.subscribe(first));
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(first).toHaveBeenCalledWith({ preference: "dark", resolved: "dark" });

  localStorage.setItem("theme", "light");
  onTestFinished(controller.subscribe(second));
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledWith({ preference: "light", resolved: "light" });
  expect(document.documentElement.dataset.theme).toBe("dark");

  controller.sync();
  expect(first).toHaveBeenLastCalledWith({ preference: "light", resolved: "light" });
  expect(second).toHaveBeenCalledTimes(2);
  expect(document.documentElement.dataset.theme).toBe("light");
});

test("초기 알림을 생략해도 저장소의 테마 변경과 전체 삭제를 구독한다", () => {
  const { controller, window, document, localStorage } = createEnvironment();
  const listener = vi.fn<ThemeChangeListener>();
  onTestFinished(controller.subscribe(listener, { immediate: false }));
  localStorage.setItem("theme", "light");
  window.dispatchEvent(new window.StorageEvent("storage", { key: "language" }));
  expect(listener).not.toHaveBeenCalled();

  window.dispatchEvent(new window.StorageEvent("storage", { key: "theme" }));
  expect(listener).toHaveBeenCalledWith({ preference: "light", resolved: "light" });
  expect(document.documentElement.dataset.theme).toBe("light");

  localStorage.clear();
  window.dispatchEvent(new window.StorageEvent("storage"));
  expect(listener).toHaveBeenCalledTimes(2);
  expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ preference: "auto" }));
});

test("페이지 복원과 Astro 전환 때마다 저장소에서 테마를 다시 읽는다", () => {
  const { controller, window, document, localStorage } = createEnvironment();
  const listener = vi.fn<ThemeChangeListener>();
  onTestFinished(controller.subscribe(listener, { immediate: false }));

  localStorage.setItem("theme", "dark");
  window.dispatchEvent(new window.Event("pageshow"));
  expect(listener).toHaveBeenLastCalledWith({ preference: "dark", resolved: "dark" });
  expect(document.documentElement.dataset.theme).toBe("dark");

  localStorage.setItem("theme", "light");
  document.dispatchEvent(new window.Event("astro:page-load"));
  expect(listener).toHaveBeenLastCalledWith({ preference: "light", resolved: "light" });
  expect(document.documentElement.dataset.theme).toBe("light");
});

test("자동 모드에서만 시스템 색상 변경을 문서와 구독자에게 반영한다", () => {
  const { controller, window, document, prefersLight } = createEnvironment();
  using matches = vi.spyOn(prefersLight, "matches", "get").mockReturnValue(true);
  const listener = vi.fn<ThemeChangeListener>();
  onTestFinished(controller.subscribe(listener));
  expect(document.documentElement.dataset.theme).toBe("light");

  matches.mockReturnValue(false);
  prefersLight.dispatchEvent(new window.Event("change"));
  expect(listener).toHaveBeenLastCalledWith({ preference: "auto", resolved: "dark" });
  expect(document.documentElement.dataset.theme).toBe("dark");

  controller.setTheme("dark");
  listener.mockClear();
  matches.mockReturnValue(true);
  prefersLight.dispatchEvent(new window.Event("change"));
  expect(listener).not.toHaveBeenCalled();
  expect(document.documentElement.dataset.theme).toBe("dark");
});

test("구독자 수가 0과 1 사이를 오갈 때만 전역 리스너를 등록하고 해제한다", () => {
  const { controller, window, document, prefersLight } = createEnvironment();
  using addWindow = vi.spyOn(window, "addEventListener");
  using removeWindow = vi.spyOn(window, "removeEventListener");
  using addDocument = vi.spyOn(document, "addEventListener");
  using removeDocument = vi.spyOn(document, "removeEventListener");
  using addMedia = vi.spyOn(prefersLight, "addEventListener");
  using removeMedia = vi.spyOn(prefersLight, "removeEventListener");
  const listener = vi.fn<ThemeChangeListener>();
  const first = controller.subscribe(listener);
  const second = controller.subscribe(listener);
  first();
  first();
  for (const type of ["storage", "pageshow"]) {
    expect(addWindow.mock.calls.filter(([event]) => event === type)).toHaveLength(1);
  }
  expect(addDocument).toHaveBeenCalledTimes(1);
  expect(addMedia).toHaveBeenCalledTimes(1);
  expect(removeWindow).not.toHaveBeenCalled();
  expect(removeDocument).not.toHaveBeenCalled();
  expect(removeMedia).not.toHaveBeenCalled();

  second();
  second();
  for (const type of ["storage", "pageshow"]) {
    expect(removeWindow.mock.calls.filter(([event]) => event === type)).toHaveLength(1);
  }
  expect(removeDocument).toHaveBeenCalledTimes(1);
  expect(removeMedia).toHaveBeenCalledTimes(1);

  const third = controller.subscribe(listener);
  second();
  listener.mockClear();
  window.dispatchEvent(new window.Event("pageshow"));
  expect(listener).toHaveBeenCalledTimes(1);
  third();
});

test("초기 알림과 변경 알림에서 예외가 발생해도 다른 구독자에게 전달한다", () => {
  const { controller } = createEnvironment();
  const failing = vi.fn<ThemeChangeListener>(() => {
    throw new Error("구독자 오류");
  });
  const listener = vi.fn<ThemeChangeListener>();
  onTestFinished(controller.subscribe(failing));
  onTestFinished(controller.subscribe(listener, { immediate: false }));
  controller.setTheme("dark");
  expect(failing).toHaveBeenCalledTimes(2);
  expect(listener).toHaveBeenCalledWith({ preference: "dark", resolved: "dark" });
});

test("첫 구독자가 알림 도중 테마를 바꾸면 다음 구독자는 최신 상태만 받는다", () => {
  const { controller, document } = createEnvironment();
  const listener = vi.fn<ThemeChangeListener>();
  onTestFinished(
    controller.subscribe(
      ({ preference }) => {
        if (preference === "dark") {
          controller.setTheme("light");
        }
      },
      { immediate: false },
    ),
  );
  onTestFinished(controller.subscribe(listener, { immediate: false }));

  controller.setTheme("dark");
  expect(listener).toHaveBeenCalledExactlyOnceWith({ preference: "light", resolved: "light" });
  expect(document.documentElement.dataset.theme).toBe("light");
});

test("알림 도중 해제하고 다시 구독하면 새 구독에 초기 상태를 한 번만 전달한다", () => {
  const { controller } = createEnvironment();
  const listener = vi.fn<ThemeChangeListener>();
  const unsubscribe = controller.subscribe(
    () => {
      unsubscribe();
      onTestFinished(controller.subscribe(listener));
    },
    { immediate: false },
  );
  controller.setTheme("light");
  expect(listener).toHaveBeenCalledTimes(1);
  expect(listener).toHaveBeenCalledWith({ preference: "light", resolved: "light" });
});
