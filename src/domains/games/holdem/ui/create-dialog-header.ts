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
  /** 아이콘을 유지하면서 닫기 버튼의 접근 가능한 이름과 툴팁을 바꿉니다. */
  readonly setCloseLabel: (label: string) => void;
}

/** 닫기 버튼의 이름은 버튼 자체에 지정하고 아이콘은 보조 기술에서 숨깁니다. */
function createCloseIcon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "20");
  svg.setAttribute("height", "20");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");

  for (const diagonal of ["M18 6 6 18", "M6 6l12 12"]) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", diagonal);
    svg.append(path);
  }

  return svg;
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
    className: holdemButtons.iconClose,
    label: "",
    testId: closeTestId,
    onClick: onClose,
    signal,
  });
  const setCloseLabel = (label: string) => {
    closeButton.setAttribute("aria-label", label);
    closeButton.title = label;
  };

  setCloseLabel(closeLabel);
  closeButton.append(createCloseIcon());
  element.append(title, closeButton);

  return { element, title, closeButton, setCloseLabel };
}
