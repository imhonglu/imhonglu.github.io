/** 혼자 플레이할 때 경기 시작 전에 선택할 수 있는 좌석 수를 나열합니다. */
export const SOLO_SEAT_COUNTS = [2, 4, 6] as const;

/** 혼자 플레이할 때 사용자 본인을 포함해 지원하는 좌석 수를 나타냅니다. */
export type SoloSeatCount = (typeof SOLO_SEAT_COUNTS)[number];
