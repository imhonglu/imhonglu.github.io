import type { Card } from "../types/card.ts";

/** 여러 뷰에서 같은 카드를 식별할 수 있도록 랭크와 무늬 이름의 첫 글자(소문자)를 조합합니다. */
export function formatCardCode({ rank, suit }: Card): string {
  const label = ["J", "Q", "K", "A"][rank - 11] ?? String(rank);
  return label + suit.charAt(0);
}
