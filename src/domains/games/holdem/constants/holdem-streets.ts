// cspell:words preflop

/** 홀덤 한 핸드의 진행 순서에 따른 스트리트 목록입니다. */
export const HOLDEM_STREETS = ["preflop", "flop", "turn", "river", "showdown"] as const;

/** 현재 베팅 라운드나 쇼다운 단계를 나타냅니다. */
export type Street = (typeof HOLDEM_STREETS)[number];
