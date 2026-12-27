import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import { holdemButtons } from "./holdem-buttons.ts";
import { holdemTypography } from "./holdem-typography.ts";

/** 홀덤 다이얼로그의 제목과 닫기 버튼을 구성합니다. */
export interface CreateDialogHeaderOptions {
  readonly titleId: string;
  readonly titleText?: string;
  readonly titleClassName?: string;
  readonly className?: string;
  readonly closeLabel: string;
  /** `holdem-` 접두사를 제외한 테스트 ID입니다. */
  readonly closeTestId: string;
  readonly onClose: () => void;
  readonly signal?: AbortSignal;
}

/** 다이얼로그에 배치할 헤더와 제목 갱신 및 포커스 이동에 사용할 요소입니다. */
export interface DialogHeader {
  readonly element: HTMLElement;
  readonly title: HTMLHeadingElement;
  readonly closeButton: HTMLButtonElement;
}

/** 제목과 닫기 버튼을 순서대로 배치한 다이얼로그 헤더를 만듭니다. */
export function createDialogHeader({
  titleId,
  titleText,
  titleClassName,
  className,
  closeLabel,
  closeTestId,
  onClose,
  signal,
}: CreateDialogHeaderOptions): DialogHeader {
  const element = createElement(
    "header",
    `flex items-center justify-between gap-2${className ? ` ${className}` : ""}`,
  );
  const title = createElement(
    "h2",
    titleClassName ? `${titleClassName} ${holdemTypography.cardTitle}` : holdemTypography.cardTitle,
    titleText,
  );
  title.id = titleId;

  const closeButton = createHoldemButton({
    className: `${holdemButtons.compactSecondary} shrink-0 text-sm`,
    label: closeLabel,
    testId: closeTestId,
    onClick: onClose,
    signal,
  });
  element.append(title, closeButton);

  return { element, title, closeButton };
}
