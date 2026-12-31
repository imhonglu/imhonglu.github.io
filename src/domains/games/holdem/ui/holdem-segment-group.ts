import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import { holdemButtons } from "./holdem-buttons.ts";

/** 세그먼트 버튼 하나에 대응하는 값과 표시 정보입니다. */
interface HoldemSegmentOption<T extends string | number> {
  readonly value: T;
  readonly label: string;
  /** `holdem-` 접두사를 제외한 테스트 ID입니다. */
  readonly testId: string;
  /** 버튼 식별 클래스입니다. 생략하면 `holdem-${testId}`를 붙입니다. */
  readonly className?: string;
}

/** 선택 그룹의 표시 정보와 선택 요청을 처리할 콜백입니다. */
export interface HoldemSegmentGroupOptions<T extends string | number> {
  /** 트랙 컨테이너에 추가할 클래스입니다. */
  readonly className?: string;
  /** `holdem-` 접두사를 제외한 트랙 테스트 ID입니다. */
  readonly testId?: string;
  readonly label: string;
  readonly options: readonly HoldemSegmentOption<T>[];
  /** 중단하면 모든 버튼의 클릭 리스너를 해제합니다. */
  readonly signal: AbortSignal;
  readonly onSelect: (value: T) => void;
}

/** 클릭 시 선택을 요청하고 호출자가 `setSelected`로 확정한 값만 표시합니다. */
export class HoldemSegmentGroup<T extends string | number> {
  /** 선택 버튼을 담은 그룹입니다. */
  readonly element: HTMLDivElement;
  readonly #buttons = new Map<T, HTMLButtonElement>();

  /**
   * 모든 버튼이 선택 해제된 상태로 그룹을 만듭니다.
   *
   * @throws `RangeError` 옵션 값이 중복되면 동기적으로 던집니다.
   */
  constructor(options: HoldemSegmentGroupOptions<T>) {
    const { className, testId, label, options: items, signal, onSelect } = options;
    this.element = createElement(
      "div",
      className ? `${className} ${holdemButtons.track}` : holdemButtons.track,
      "",
      testId,
    );
    this.element.setAttribute("role", "group");
    this.element.setAttribute("aria-label", label);

    for (const option of items) {
      const { value } = option;
      if (this.#buttons.has(value)) {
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
      this.#buttons.set(value, button);
      this.element.append(button);
    }
  }

  /** 확정된 선택을 표시합니다. `null`을 전달하면 모든 버튼의 선택을 해제합니다. */
  setSelected(value: T | null): void {
    const selected = value === null ? undefined : this.#buttons.get(value);
    for (const button of this.#buttons.values()) {
      button.setAttribute("aria-pressed", String(button === selected));
    }
  }

  /** 모든 버튼을 함께 비활성화하거나 다시 활성화합니다. */
  setDisabled(isDisabled: boolean): void {
    for (const button of this.#buttons.values()) {
      button.disabled = isDisabled;
    }
  }

  /** 기존 버튼을 유지하면서 각 값에 해당하는 레이블만 갱신합니다. */
  setLabels(resolveLabel: (value: T) => string): void {
    for (const [value, button] of this.#buttons) {
      button.textContent = resolveLabel(value);
    }
  }

  /** 보조 기술에 전달할 그룹 이름을 갱신합니다. */
  setGroupLabel(label: string): void {
    this.element.setAttribute("aria-label", label);
  }

  /** 포커스를 복원할 때 사용할 버튼을 반환합니다. 해당 값이 없으면 `undefined`를 반환합니다. */
  getButton(value: T): HTMLButtonElement | undefined {
    return this.#buttons.get(value);
  }
}
