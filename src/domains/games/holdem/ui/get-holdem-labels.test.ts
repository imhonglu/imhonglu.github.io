// cspell:words preflop
import { describe, expect, it } from "vitest";

import {
  HOLDEM_HAND_EXAMPLE_BY_CATEGORY,
  HOLDEM_HAND_EXAMPLES,
} from "../constants/hand-examples.ts";
import { getHoldemLabels, type HoldemTermKey } from "./get-holdem-labels.ts";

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
        "F Fold / C Check or call / R Bet or raise / N or Enter Next / H Hint / T Tracker / ? Rules / M Mute",
    });
    expect(getHoldemLabels("ko")).toMatchObject({
      speed: "속도",
      speeds: { slow: "느림", normal: "보통", fast: "빠름" },
      sound: "소리",
      soundOn: "소리 켬",
      soundOff: "음소거",
      thinking: "고민 중",
      shortcuts:
        "F 폴드 / C 체크 또는 콜 / R 베팅 또는 레이즈 / N 또는 Enter 다음 / H 힌트 / T 트래커 / ? 규칙 / M 음소거",
    });
  });

  it.each([
    ["en", "47 unseen"],
    ["ko", "미공개 47장"],
  ])("formats the unseen card count in %s", (locale, expected) => {
    const { unseenPrefix, unseenSuffix } = getHoldemLabels(locale).hint;

    expect(`${unseenPrefix}47${unseenSuffix}`).toBe(expected);
  });

  it("localizes seat tooltips, additional chips and outs controls", () => {
    expect(getHoldemLabels("en")).toMatchObject({
      dealerTitle: "Dealer button",
      smallBlindTitle: "Small blind (forced half bet)",
      bigBlindTitle: "Big blind (forced opening bet)",
      addChipsPrefix: "+",
      addChipsSuffix: " more",
      showAllOuts: "Show all outs",
      showLessOuts: "Show fewer outs",
    });
    expect(getHoldemLabels("ko")).toMatchObject({
      dealerTitle: "딜러 버튼 (기준 자리)",
      smallBlindTitle: "스몰 블라인드 (의무 소액 베팅)",
      bigBlindTitle: "빅 블라인드 (의무 기본 베팅)",
      addChipsPrefix: "+",
      addChipsSuffix: " 추가",
      showAllOuts: "전체 아웃 보기",
      showLessOuts: "접기",
    });
  });

  it.each(["ko", "en"])("explains all hands and shortcuts in the %s guide", (locale) => {
    const { categories, rules } = getHoldemLabels(locale);
    const descriptions = Object.values(rules.handDescriptions);

    expect(Object.keys(rules.handDescriptions).sort()).toEqual(Object.keys(categories).sort());
    expect(new Set(descriptions).size).toBe(10);
    for (const description of descriptions) {
      expect(/[가-힣]/u.test(description)).toBe(locale === "ko");
    }
    expect(rules.handDescriptions.straight).toContain("A-2-3-4-5");
    expect(rules.flowItems).toHaveLength(4);
    expect(rules.actionItems).toHaveLength(6);
    expect(rules.shortcutItems.map(({ term }) => term)).toEqual([
      "F",
      "C",
      "R",
      "N / Enter",
      "H",
      "T",
      "M",
      "?",
      "Esc",
    ]);
    expect(rules.shortcutItems).toContainEqual({
      term: "?",
      summary: locale === "ko" ? "규칙 가이드 열기/닫기" : "Open or close rules guide",
    });
  });

  it("localizes the glossary navigation and hand progress", () => {
    expect(getHoldemLabels("en")).toMatchObject({
      streetProgress: "Hand progress",
      rules: {
        tabs: { glossary: "Glossary" },
        glossaryGroups: {
          streets: "Streets (Hand Flow)",
          shapes: "Starting Hands (Preflop)",
          table: "Table & Deck Tracker",
        },
      },
    });
    expect(getHoldemLabels("ko")).toMatchObject({
      streetProgress: "진행 단계",
      rules: {
        tabs: { glossary: "용어 사전" },
        glossaryGroups: {
          streets: "진행 단계 (스트리트)",
          shapes: "시작 패 (프리플롭)",
          table: "테이블 / 덱트래커 용어",
        },
      },
    });
  });

  it.each(["ko", "en"])("defines all 35 glossary terms in %s", (locale) => {
    const { terms } = getHoldemLabels(locale);
    const keys = [
      "street:preflop",
      "street:flop",
      "street:turn",
      "street:river",
      "street:showdown",
      "category:royal-flush",
      "category:straight-flush",
      "category:four-of-a-kind",
      "category:full-house",
      "category:flush",
      "category:straight",
      "category:three-of-a-kind",
      "category:two-pair",
      "category:one-pair",
      "category:high-card",
      "shape:pocket-pair",
      "shape:suited-connector",
      "shape:suited",
      "shape:connector",
      "shape:high-card",
      "action:fold",
      "action:check",
      "action:call",
      "action:bet",
      "action:raise",
      "action:all-in",
      "table:pot",
      "table:main-pot",
      "table:side-pot",
      "table:blinds",
      "table:dealer",
      "table:small-blind",
      "table:big-blind",
      "table:outs",
      "table:unseen",
    ] satisfies HoldemTermKey[];

    expect(Object.keys(terms)).toHaveLength(35);
    expect(Object.keys(terms).sort()).toEqual(keys.sort());
    for (const key of keys) {
      const { title, badge, summary } = terms[key];
      for (const text of [title, badge, summary]) {
        expect(/[가-힣]/u.test(text)).toBe(locale === "ko");
      }
    }
  });

  it.each(["ko", "en"])("ranks the %s glossary hands in the guide's example order", (locale) => {
    const { terms, categories, rules } = getHoldemLabels(locale);
    const isKorean = locale === "ko";

    expect(terms["category:royal-flush"].badge).toBe(
      isKorean ? "족보 1/10 (최강)" : "Rank 1/10 (Best)",
    );
    expect(terms["category:high-card"].badge).toBe(
      isKorean ? "족보 10/10 (최하위)" : "Rank 10/10 (Lowest)",
    );
    expect(HOLDEM_HAND_EXAMPLES).toHaveLength(10);
    for (const [index, example] of HOLDEM_HAND_EXAMPLES.entries()) {
      const { category } = example;
      const entry = terms[`category:${category}`];
      expect(HOLDEM_HAND_EXAMPLE_BY_CATEGORY[category]).toBe(example);
      expect(entry.title).toBe(categories[category]);
      expect(entry.summary).toBe(rules.handDescriptions[category]);
      expect(entry.badge).toContain(`${isKorean ? "족보" : "Rank"} ${index + 1}/10`);
    }
  });

  it.each(["ko", "en"])("uses nonempty keyboard text throughout %s labels", (locale) => {
    const {
      hint: { unseenPrefix, ...hint },
      ...table
    } = getHoldemLabels(locale);

    function checkText(value: unknown): void {
      if (typeof value === "object" && value !== null) {
        Object.values(value).forEach(checkText);
        return;
      }

      expect(value).toMatch(/^[\x20-\x7E가-힣ㄱ-ㅎㅏ-ㅣ]+$/u);
      expect(value).toMatch(/\S/u);
    }

    checkText({ ...table, hint });
    if (locale === "ko") {
      checkText(unseenPrefix);
    }
  });
});
