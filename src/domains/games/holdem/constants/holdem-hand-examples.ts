import type { HandCategory } from "../types/hand-rank.ts";

/** 족보 서열과 툴팁에서 공유하는 5장 예시 카드 묶음입니다. */
interface HoldemHandExample {
  readonly category: HandCategory;
  readonly cards: string;
  readonly coreCount: number;
}

/** 최강 족보부터 최하위 순으로 정렬한 10개 족보 예시입니다. */
export const HOLDEM_HAND_EXAMPLES = [
  { category: "royal-flush", cards: "A♠ K♠ Q♠ J♠ T♠", coreCount: 5 },
  { category: "straight-flush", cards: "9♥ 8♥ 7♥ 6♥ 5♥", coreCount: 5 },
  { category: "four-of-a-kind", cards: "Q♠ Q♥ Q♦ Q♣ 7♠", coreCount: 4 },
  { category: "full-house", cards: "K♠ K♥ K♦ 9♣ 9♠", coreCount: 5 },
  { category: "flush", cards: "A♥ J♥ 8♥ 5♥ 2♥", coreCount: 5 },
  { category: "straight", cards: "T♠ 9♦ 8♣ 7♥ 6♠", coreCount: 5 },
  { category: "three-of-a-kind", cards: "J♠ J♥ J♦ A♣ 4♠", coreCount: 3 },
  { category: "two-pair", cards: "K♠ K♦ 9♥ 9♣ A♠", coreCount: 4 },
  { category: "one-pair", cards: "A♠ A♥ K♦ 8♣ 3♠", coreCount: 2 },
  { category: "high-card", cards: "A♠ K♦ J♣ 7♥ 2♠", coreCount: 0 },
] as const satisfies readonly HoldemHandExample[];
