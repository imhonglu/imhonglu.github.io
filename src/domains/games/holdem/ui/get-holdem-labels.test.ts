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

  it("localizes match results, rematches and action dock states", () => {
    expect(getHoldemLabels("en")).toMatchObject({
      p2p: { waitingForRematch: "Waiting for host to start a rematch or return to lobby..." },
      playAgain: "Play Again",
      rematch: "Rematch",
      eliminated: "Eliminated",
      matchVictory: "You won the match!",
      wonMatchSuffix: " wins",
      handsPlayedSuffix: " hands",
      eliminatedNotice: "You are out of chips.",
      spectating: "Spectating",
      waitingForActor: "Waiting for",
      foldedSpectating: "Folded this hand - watching the rest of the hand.",
      wonByFold: "Won uncontested",
    });
    expect(getHoldemLabels("ko")).toMatchObject({
      p2p: { waitingForRematch: "호스트가 재경기 또는 로비 복귀를 준비 중입니다..." },
      playAgain: "다시 하기",
      rematch: "재경기",
      eliminated: "탈락",
      matchVictory: "매치 우승!",
      wonMatchSuffix: " 우승",
      handsPlayedSuffix: "핸드",
      eliminatedNotice: "칩을 모두 소진해 탈락했습니다.",
      spectating: "관전 중",
      waitingForActor: "차례 대기",
      foldedSpectating: "이번 핸드에서 폴드했습니다 - 진행을 지켜보는 중입니다.",
      wonByFold: "상대 폴드 승",
    });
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
