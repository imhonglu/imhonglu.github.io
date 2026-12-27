import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import { holdemButtons } from "./holdem-buttons.ts";

/** 세그먼트 버튼 하나에 대응하는 값과 표시 정보입니다. */
interface SegmentOption<T extends string | number> {
  readonly value: T;
  readonly label: string;
  /** `holdem-` 접두사를 제외한 테스트 ID입니다. */
  readonly testId: string;
  /** 버튼 식별 클래스입니다. 생략하면 `holdem-${testId}`를 붙입니다. */
  readonly className?: string;
}

/** 선택 그룹의 표시 정보와 선택 요청을 처리할 콜백입니다. */
export interface CreateSegmentGroupOptions<T extends string | number> {
  /** 트랙 컨테이너에 추가할 클래스입니다. */
  readonly className?: string;
  /** `holdem-` 접두사를 제외한 트랙 테스트 ID입니다. */
  readonly testId?: string;
  readonly label: string;
  readonly options: readonly SegmentOption<T>[];
  readonly signal: AbortSignal;
  readonly onSelect: (value: T) => void;
}

/** 기존 버튼을 유지하면서 확정된 선택과 레이블을 반영하는 그룹입니다. */
export interface SegmentGroup<T extends string | number> {
  readonly element: HTMLDivElement;
  readonly buttons: ReadonlyMap<T, HTMLButtonElement>;
  /** `null`을 전달하면 모든 버튼의 선택을 해제합니다. */
  setSelected(value: T | null): void;
  setLabels(resolveLabel: (value: T) => string): void;
  setGroupLabel(label: string): void;
}

/** 클릭 시 선택을 요청하고 호출자가 `setSelected`로 확정한 값만 표시합니다. */
export function createSegmentGroup<T extends string | number>({
  className,
  testId,
  label,
  options,
  signal,
  onSelect,
}: CreateSegmentGroupOptions<T>): SegmentGroup<T> {
  const element = createElement(
    "div",
    className ? `${className} ${holdemButtons.track}` : holdemButtons.track,
    "",
    testId,
  );
  element.setAttribute("role", "group");
  element.setAttribute("aria-label", label);

  const buttons = new Map<T, HTMLButtonElement>();
  for (const option of options) {
    const { value } = option;
    if (buttons.has(value)) {
      throw new RangeError(`Duplicate segment option value: ${String(value)}`);
    }

    const button = createHoldemButton({
      className: `${option.className ?? `holdem-${option.testId}`} ${holdemButtons.segment}`,
      label: option.label,
      testId: option.testId,
      signal,
      onClick: () => onSelect(value),
    });
    button.setAttribute("aria-pressed", "false");
    buttons.set(value, button);
    element.append(button);
  }

  return {
    element,
    buttons,
    setSelected(value) {
      const selected = value === null ? undefined : buttons.get(value);
      for (const button of buttons.values()) {
        button.setAttribute("aria-pressed", String(button === selected));
      }
    },
    setLabels(resolveLabel) {
      for (const [key, button] of buttons) {
        button.textContent = resolveLabel(key);
      }
    },
    setGroupLabel(groupLabel) {
      element.setAttribute("aria-label", groupLabel);
    },
  };
}
