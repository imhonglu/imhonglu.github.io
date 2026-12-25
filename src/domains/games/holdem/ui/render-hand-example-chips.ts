import { createElement } from "./create-element.ts";

/** 족보 예시의 카드와 강조 범위, 칩 배치와 여백을 지정합니다. */
export interface HandExampleChipsOptions {
  /** 공백으로 구분한 카드 5장입니다. */
  readonly cards: string;
  /** 첫 카드부터 강조할 카드 수입니다. */
  readonly coreCount: number;
  /** 칩을 감싸는 요소에 추가할 클래스입니다. */
  readonly containerClasses?: string;
  /** 각 칩의 세로 여백을 지정하며 기본값은 `py-0.5`입니다. */
  readonly chipPaddingClasses?: string;
}

/** 족보를 결정하는 카드를 강조한 예시 칩 묶음을 반환합니다. */
export function renderHandExampleChips(options: HandExampleChipsOptions): HTMLElement {
  const { cards, coreCount, containerClasses = "" } = options;
  const padding = options.chipPaddingClasses ?? "py-0.5";
  const chips = createElement("div", `flex flex-wrap gap-1 ${containerClasses}`.trimEnd());

  for (const [index, card] of cards.split(" ").entries()) {
    // 다크 모드에서 text-danger와 bg-caution-surface의 명도 대비는 4.22:1입니다.
    // dark:bg-canvas를 쓰면 약 6.0:1로 WCAG 2.1 AA 일반 텍스트 기준을 충족합니다.
    const surface =
      index < coreCount
        ? "border-caution bg-caution-surface dark:bg-canvas dark:ring-1 dark:ring-caution/50"
        : "border-line bg-canvas";
    const color = /[♥♦]/u.test(card) ? "text-danger" : "text-ink";
    const chip = createElement(
      "span",
      `rounded-sm border px-1.5 ${padding} font-mono text-xs leading-none font-semibold ${surface} ${color}`,
      card,
    );
    chip.lang = "en";
    chips.append(chip);
  }

  return chips;
}
