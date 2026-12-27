import { createElement } from "./create-element.ts";

/** 문자 카드 칩의 내용과 표시 스타일입니다. */
export interface CreateCardChipOptions {
  readonly text: string;
  /** 하트·다이아몬드처럼 테마 표면에서 빨간 수트 색상을 적용할지 지정합니다. */
  readonly isRed: boolean;
  /** 표면·여백 등 호출부별 추가 클래스입니다. */
  readonly className?: string;
}

/** 카드의 숫자와 수트를 영문 고정폭 문자로 표시하는 칩을 만듭니다. */
export function createCardChip({ text, isRed, className }: CreateCardChipOptions) {
  const color = isRed ? "text-danger" : "text-ink";
  const classes = [
    "rounded-sm border font-mono text-xs leading-none font-semibold",
    className,
    color,
  ]
    .filter(Boolean)
    .join(" ");
  const chip = createElement("span", classes, text);
  chip.lang = "en";

  return chip;
}
