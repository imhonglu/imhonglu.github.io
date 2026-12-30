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

  it.each([
    ["ko", "방 초대 QR 코드", "카메라로 스캔해 참가 화면 열기"],
    ["en", "Room invite QR code", "Scan to open the room invitation"],
  ])("localizes the room invite QR code in %s", (locale, inviteQrLabel, inviteQrHint) => {
    expect(getHoldemLabels(locale).p2p).toMatchObject({ inviteQrLabel, inviteQrHint });
  });

  it.each([
    ["ko", "대기 로비", "호스트 연결 종료"],
    ["en", "Waiting Lobby", "Host Disconnected"],
  ])("localizes lobby and host disconnect titles in %s", (locale, lobbyTitle, endedTitle) => {
    const { p2p } = getHoldemLabels(locale);

    expect(p2p.lobbyTitle).toBe(lobbyTitle);
    expect(p2p.endedTitle).toBe(endedTitle);
  });

  it("방을 닫는 호스트에게 솔로 모드와 방 설정 복귀를 구분해 안내한다", () => {
    const { p2p } = getHoldemLabels("ko");

    expect(p2p.close).toBe("닫기");
    expect(p2p.disbandConfirmMessage).toContain("호스트는 솔로 모드로 돌아갑니다");
    expect(p2p.disbandLeaveMessage).toBe(
      "방을 닫으면 모든 플레이어의 연결이 끊기고 호스트는 방 설정으로 돌아갑니다.",
    );
    expect(p2p.disbandConfirmAction).toContain("방 닫");
    expect(p2p.disbandCancelAction).toBe("로비에 남기");
  });

  it("distinguishes returning to Solo mode from leaving for Room Setup", () => {
    const { p2p } = getHoldemLabels("en");

    expect(p2p.close).toBe("Close");
    expect(p2p.disbandConfirmMessage).toContain("returns you to Solo mode");
    expect(p2p.disbandLeaveMessage).toBe(
      "Leaving this room disconnects other players and returns you to Room Setup.",
    );
    expect(p2p.disbandConfirmAction).toContain("Close Room");
    expect(p2p.disbandCancelAction).toBe("Stay in Lobby");
  });

  it.each(["ko", "en"])(
    "offers conditional connection recovery steps without raw diagnostics in %s",
    (locale) => {
      const { p2p } = getHoldemLabels(locale);
      const isKorean = locale === "ko";

      expect(p2p).not.toHaveProperty("diagnosticsTitle");
      expect(p2p).not.toHaveProperty("diagnosticsEmpty");
      expect(p2p.peerConnectWarning).toContain(
        isKorean ? "연결되지 않으면 한쪽 기기를" : "if it does not connect, switch one device",
      );
      expect(p2p.peerConnectWarning).toContain("Wi-Fi");
      expect(p2p.peerConnectWarning).toContain("5G/LTE");
      expect(p2p.peerConnectWarning).toContain(isKorean ? "사내망" : "corporate network");
      expect(p2p.relayWarning).toContain(
        isKorean ? "방에 참가할 수 없다면" : "If you cannot join the room",
      );
      expect(p2p.relayWarning).toContain(isKorean ? "방화벽" : "firewall");
      expect(p2p.relayWarning).toContain(isKorean ? "다시 시도" : "try again");
      expect(p2p.connectFailed).toContain(isKorean ? "다른 네트워크" : "switch networks");
      expect(p2p.searchingHost).toContain(isKorean ? "방 코드" : "room code");
      expect(p2p.searchingHost).toContain(isKorean ? "방을 계속 열어" : "room open");
    },
  );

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

  it.each(["ko", "en"])("omits unused table and hint labels in %s", (locale) => {
    const labels = getHoldemLabels(locale);

    expect(labels).not.toHaveProperty("sound");
    expect(labels.hint).not.toHaveProperty("currentHand");
    expect(labels.hint).not.toHaveProperty("totalOuts");
  });

  it("localizes pacing, sound, thinking and shortcuts in both languages", () => {
    expect(getHoldemLabels("en")).toMatchObject({
      speed: "Speed",
      speeds: { slow: "Slow", normal: "Normal", fast: "Fast" },
      soundOn: "Sound on",
      soundOff: "Muted",
      thinking: "Thinking",
      shortcuts:
        "F Fold / C Check or call / R Bet or raise / N or Enter Next / H Hint / T Tracker / ? Rules / M Mute",
    });
    expect(getHoldemLabels("ko")).toMatchObject({
      speed: "속도",
      speeds: { slow: "느림", normal: "보통", fast: "빠름" },
      soundOn: "소리 켬",
      soundOff: "음소거",
      thinking: "고민 중",
      shortcuts:
        "F 폴드 / C 체크 또는 콜 / R 베팅 또는 레이즈 / N 또는 Enter 다음 / H 힌트 / T 트래커 / ? 규칙 / M 음소거",
    });
  });

  it.each(["ko", "en"])("localizes settings and mobile rail labels in %s", (locale) => {
    const { settings, settingsMenu, displaySettings, matchSettings, mobileRailLabel, logShort } =
      getHoldemLabels(locale);
    const isKorean = locale === "ko";
    const labels = {
      settings,
      settingsMenu,
      displaySettings,
      matchSettings,
      mobileRailLabel,
      logShort,
    };

    for (const label of Object.values(labels)) {
      expect(label).toMatch(/\S/u);
      expect(/[가-힣]/u.test(label)).toBe(isKorean);
    }

    expect(labels).toEqual(
      isKorean
        ? {
            settings: "설정",
            settingsMenu: "테이블 설정",
            displaySettings: "화면 표시",
            matchSettings: "매치",
            mobileRailLabel: "보조 정보",
            logShort: "기록",
          }
        : {
            settings: "Settings",
            settingsMenu: "Table settings",
            displaySettings: "Display",
            matchSettings: "Match",
            mobileRailLabel: "Table tools",
            logShort: "Log",
          },
    );
  });

  it.each([
    ["ko", "진행 기록", "아직 기록이 없습니다.", "건", "덱 트래커"],
    ["en", "Hand log", "No actions yet.", "", "Deck Tracker"],
  ])(
    "localizes the hand log and deck tracker in %s",
    (locale, log, emptyLog, logCountSuffix, trackerTitle) => {
      expect(getHoldemLabels(locale)).toMatchObject({
        log,
        emptyLog,
        logCountSuffix,
        hint: { trackerTitle },
      });
    },
  );

  it.each([
    ["ko", "나", "내 차례 - 행동을 선택하세요", "족보 강도"],
    ["en", "You", "Your turn - choose an action", "Hand strength"],
  ])(
    "localizes hero, action dock and hand strength labels in %s",
    (locale, youTag, yourTurnAction, handStrength) => {
      const labels = getHoldemLabels(locale);

      for (const label of [labels.youTag, labels.yourTurnAction, labels.handStrength]) {
        expect(label).toMatch(/\S/u);
      }

      expect(labels).toMatchObject({ youTag, yourTurnAction, handStrength });
    },
  );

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
      expect(description).toMatch(/\S/u);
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

  it.each([
    [
      "en",
      "Cards other than your 2 hole cards and the shared board cards, used to calculate draw odds.",
    ],
    [
      "ko",
      "내 카드 2장과 공용 카드를 제외한 나머지 카드 장수로, 드로우 확률 계산의 기준이 됩니다.",
    ],
  ])("explains which cards count as unseen in %s", (locale, expectedSummary) => {
    const { summary } = getHoldemLabels(locale).terms["table:unseen"];

    expect(summary).toBe(expectedSummary);
  });

  it.each([
    [
      "en",
      "Remaining by suit",
      "Cards left in each suit outside your 2 hole cards and the shared board. Useful for gauging flush draws.",
    ],
    [
      "ko",
      "무늬별 남은 카드",
      "내 카드 2장과 공용 카드를 제외한 나머지 카드의 무늬별 장수입니다. 플러시 가능성을 가늠할 때 참고합니다.",
    ],
  ])("explains remaining cards by suit in %s", (locale, label, expectedSummary) => {
    const { hint, terms } = getHoldemLabels(locale);
    const { title, badge, summary } = terms["table:remaining-suits"];

    expect(hint.remainingSuitsLabel).toBe(label);
    expect(title).toBe(hint.remainingSuitsLabel);
    expect(badge).toBe(terms["table:unseen"].badge);
    expect(summary).toBe(expectedSummary);
  });

  it.each([
    ["en", "current bet", "all remaining chips if short"],
    ["ko", "현재 최고 베팅액", "남은 칩을 모두 걸어"],
  ])("explains full and short-stack calls in the %s glossary and guide", (locale, full, short) => {
    const { actions, rules, terms } = getHoldemLabels(locale);
    const { summary } = terms["action:call"];

    expect(summary).toContain(full);
    expect(summary).toContain(short);
    expect(rules.actionItems).toContainEqual({ term: actions.call, summary });
  });

  it.each(["ko", "en"])("localizes glossary entries in %s", (locale) => {
    const { terms } = getHoldemLabels(locale);

    for (const { title, badge, summary } of Object.values(terms)) {
      for (const text of [title, badge, summary]) {
        expect(/[가-힣]/u.test(text)).toBe(locale === "ko");
      }
    }
  });

  it.each(["ko", "en"])("marks the strongest and weakest hands in %s", (locale) => {
    const { terms } = getHoldemLabels(locale);
    const isKorean = locale === "ko";

    expect(terms["category:royal-flush"].badge).toBe(
      isKorean ? "족보 1/10 (최강)" : "Rank 1/10 (Best)",
    );
    expect(terms["category:high-card"].badge).toBe(
      isKorean ? "족보 10/10 (최하위)" : "Rank 10/10 (Lowest)",
    );
  });

  it.each(["ko", "en"])("uses nonempty keyboard text throughout %s labels", (locale) => {
    const {
      hint: { unseenPrefix, ...hint },
      logCountSuffix,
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
    checkText(`3${logCountSuffix}`);
    checkText(`${unseenPrefix}47${hint.unseenSuffix}`);
    expect(unseenPrefix).toMatch(locale === "ko" ? /\S/u : /^$/u);
  });
});
