import { describe, expect, it, onTestFinished, vi } from "vitest";

import { isReducedMotion } from "./is-reduced-motion.ts";

describe("isReducedMotion", () => {
  it.each([true, false])("모션 감소 쿼리의 결과가 %s이면 그대로 반환한다", (matches) => {
    const matchMedia = vi
      .fn<(query: string) => Pick<MediaQueryList, "matches">>()
      .mockReturnValue({ matches });
    vi.stubGlobal("window", { matchMedia });
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });

    expect(isReducedMotion()).toBe(matches);
    expect(matchMedia).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
  });

  it("브라우저가 matchMedia를 지원하지 않으면 false를 반환한다", () => {
    vi.stubGlobal("window", { matchMedia: undefined });
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });

    expect(isReducedMotion()).toBe(false);
  });

  it("window가 없는 환경에서는 false를 반환한다", () => {
    expect(isReducedMotion()).toBe(false);
  });
});
