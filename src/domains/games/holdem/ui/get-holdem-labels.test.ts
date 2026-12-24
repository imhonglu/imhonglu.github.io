// cspell:words preflop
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

  it("localizes pacing, sound, thinking and shortcuts in both languages", () => {
    expect(getHoldemLabels("en")).toMatchObject({
      speed: "Speed",
      speeds: { slow: "Slow", normal: "Normal", fast: "Fast" },
      sound: "Sound",
      soundOn: "Sound on",
      soundOff: "Muted",
      thinking: "Thinking",
      shortcuts:
        "F Fold / C Check or call / R Bet or raise / N Next hand / H Hint / T Tracker / M Mute",
    });
    expect(getHoldemLabels("ko")).toMatchObject({
      speed: "속도",
      speeds: { slow: "느림", normal: "보통", fast: "빠름" },
      sound: "소리",
      soundOn: "소리 켬",
      soundOff: "음소거",
      thinking: "고민 중",
      shortcuts:
        "F 폴드 / C 체크 또는 콜 / R 베팅 또는 레이즈 / N 다음 핸드 / H 힌트 / T 트래커 / M 음소거",
    });
  });

  it.each([
    ["en", "47 unseen"],
    ["ko", "미공개 47장"],
  ])("formats the unseen card count in %s", (locale, expected) => {
    const { unseenPrefix, unseenSuffix } = getHoldemLabels(locale).hint;

    expect(`${unseenPrefix}47${unseenSuffix}`).toBe(expected);
  });

  it.each(["ko", "en"])("uses nonempty keyboard text throughout %s labels", (locale) => {
    const { hint, p2p, ...table } = getHoldemLabels(locale);
    const { preflopShapes, unseenPrefix, ...messages } = hint;
    const strings = Object.values(table).flatMap((value) =>
      typeof value === "string" ? [value] : Object.values(value),
    );

    for (const text of [
      ...strings,
      ...Object.values({ ...p2p }),
      ...Object.values(messages),
      ...Object.values(preflopShapes),
      ...(locale === "ko" ? [unseenPrefix] : []),
    ]) {
      expect(text.trim()).not.toBe("");
      expect(text).toMatch(/^[\x20-\x7E가-힣ㄱ-ㅎㅏ-ㅣ]+$/u);
    }
  });
});
