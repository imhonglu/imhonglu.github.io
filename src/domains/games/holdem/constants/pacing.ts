// cspell:words Doherty Johansen Pichlmair holdem
/** 봇의 행동과 카드 연출에 적용할 수 있는 진행 속도 목록입니다. */
export const HOLDEM_SPEEDS = ["slow", "normal", "fast"] as const;

/** 홀덤 테이블의 진행 속도입니다. */
export type HoldemSpeed = (typeof HOLDEM_SPEEDS)[number];

/** 사용자가 속도를 선택하기 전까지 적용할 기본값입니다. */
export const DEFAULT_HOLDEM_SPEED: HoldemSpeed = "normal";

/** 테이블 설정을 저장하는 `localStorage` 키입니다. */
export const HOLDEM_STORAGE_KEYS = {
  speed: "holdem:speed",
  muted: "holdem:muted",
  hint: "holdem:hint",
  tracker: "holdem:tracker",
} as const;

/** 봇의 대기 시간과 카드 공개 및 정산 간격을 밀리초로 지정합니다. */
export interface HoldemPacingProfile {
  /** 체크처럼 부담이 적은 행동을 하기 전 대기 시간입니다. */
  readonly botQuickMs: number;
  /** 일반적인 콜이나 첫 베팅 전 대기 시간입니다. */
  readonly botBaseMs: number;
  /** 큰 베팅이나 레이즈, 올인에 대응하기 전 대기 시간입니다. */
  readonly botHeavyMs: number;
  /** 새 스트리트가 시작될 때 추가로 기다리는 시간입니다. */
  readonly streetBeatMs: number;
  /** 같은 스트리트에서 보드 카드를 한 장씩 펼치는 간격입니다. */
  readonly cardStaggerMs: number;
  /** 쇼다운에서 홀 카드 한 장을 뒤집는 데 걸리는 시간입니다. */
  readonly revealDurationMs: number;
  /** 좌석별로 첫 홀 카드를 뒤집기 시작하는 간격입니다. */
  readonly revealSeatStaggerMs: number;
  /** 한 좌석에서 첫 카드와 두 번째 카드를 뒤집기 시작하는 간격입니다. */
  readonly revealCardStaggerMs: number;
  /** 남은 보드를 연달아 공개할 때 플롭, 턴, 리버를 시작하는 간격입니다. */
  readonly runoutStreetMs: number;
  /**
   * 마지막 보드 카드를 펼치기 시작한 시점부터 정산까지의 시간입니다.
   *
   * @remarks
   * 새 보드 카드가 없으면 마지막 홀 카드를 다 뒤집은 시점부터 셉니다.
   */
  readonly settleLeadMs: number;
}

/**
 * 진행 속도별로 봇의 대기 시간과 카드 공개 및 정산 시점을 정합니다.
 *
 * @remarks
 * Nielsen의 응답 시간 기준(0.1초, 1초), Doherty의 몰입 기준(400ms),
 * Pichlmair와 Johansen의 게임 조작감 연구를 참고했습니다.
 */
export const HOLDEM_PACING_PROFILES = {
  slow: {
    botQuickMs: 900,
    botBaseMs: 1200,
    botHeavyMs: 1650,
    streetBeatMs: 800,
    cardStaggerMs: 145,
    revealDurationMs: 420,
    revealSeatStaggerMs: 240,
    revealCardStaggerMs: 90,
    runoutStreetMs: 1000,
    settleLeadMs: 450,
  },
  normal: {
    botQuickMs: 620,
    botBaseMs: 850,
    botHeavyMs: 1180,
    streetBeatMs: 550,
    cardStaggerMs: 110,
    revealDurationMs: 340,
    revealSeatStaggerMs: 180,
    revealCardStaggerMs: 70,
    runoutStreetMs: 720,
    settleLeadMs: 340,
  },
  fast: {
    botQuickMs: 300,
    botBaseMs: 420,
    botHeavyMs: 560,
    streetBeatMs: 260,
    cardStaggerMs: 65,
    revealDurationMs: 220,
    revealSeatStaggerMs: 110,
    revealCardStaggerMs: 45,
    runoutStreetMs: 360,
    // 마지막 카드가 자리를 잡은 뒤 정산하려면 모든 속도에서 260ms(`--duration-slow`) 이상이어야 합니다.
    settleLeadMs: 280,
  },
} satisfies Record<HoldemSpeed, HoldemPacingProfile>;
