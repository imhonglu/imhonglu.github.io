import { describe, expect, it } from "vitest";

import { getHoldemLabels } from "./get-holdem-labels.ts";

describe("getHoldemLabels", () => {
  it("selects Korean and English and defaults to English", () => {
    expect(getHoldemLabels("ko").locale).toBe("ko");
    expect(getHoldemLabels("en").locale).toBe("en");
    expect(getHoldemLabels("ja").locale).toBe("en");
    expect(getHoldemLabels(undefined).locale).toBe("en");
    expect(getHoldemLabels().locale).toBe("en");
  });

  it.each(["ko", "en"])("uses nonempty keyboard text throughout %s labels", (locale) => {
    const { p2p, ...table } = getHoldemLabels(locale);
    const strings = Object.values(table).flatMap((value) =>
      typeof value === "string" ? [value] : Object.values(value),
    );

    for (const text of [...strings, ...Object.values({ ...p2p })]) {
      expect(text.trim()).not.toBe("");
      expect(text).toMatch(/^[\x20-\x7E가-힣ㄱ-ㅎㅏ-ㅣ]+$/u);
    }
  });
});
