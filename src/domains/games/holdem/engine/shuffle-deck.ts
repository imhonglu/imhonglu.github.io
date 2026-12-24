import type { Card } from "../types/card.ts";

/**
 * 카드 배열의 복사본을 Fisher-Yates 알고리즘으로 섞어 반환합니다.
 *
 * @param rng - [0, 1) 범위의 난수를 생성합니다. 생략하면 `Math.random`을 사용합니다.
 *
 * @throws `RangeError` - 난수가 `[0, 1)` 범위를 벗어나면 동기적으로 던집니다.
 */
export function shuffleDeck(cards: readonly Card[], rng: () => number = Math.random): Card[] {
  const shuffled = [...cards];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const current = shuffled[i];
    const picked = shuffled[j];

    if (current === undefined || picked === undefined || j > i) {
      throw new RangeError("Expected a random value in [0, 1).");
    }

    shuffled[i] = picked;
    shuffled[j] = current;
  }

  return shuffled;
}
