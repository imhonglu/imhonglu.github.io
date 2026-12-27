// cspell:words labelledby
import { createDialogHeader } from "./create-dialog-header.ts";
import { createElement } from "./create-element.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";

let nextRoomCardId = 0;

/** 방 카드의 식별자와 닫기 버튼 동작을 지정합니다. */
export interface CreateRoomCardOptions {
  /** `holdem-` 접두사를 제외한 테스트 ID입니다. */
  readonly testId: string;
  readonly closeLabel: string;
  readonly onClose: () => void;
  readonly signal?: AbortSignal;
}

/** 화면별 내용을 채울 방 카드와 제목, 닫기 버튼입니다. */
export interface HoldemRoomCard {
  readonly element: HTMLElement;
  readonly title: HTMLHeadingElement;
  readonly closeButton: HTMLButtonElement;
  /** 언어를 전환할 때 닫기 아이콘을 유지하고 버튼 이름과 툴팁을 바꿉니다. */
  readonly setCloseLabel: (label: string) => void;
}

/** 상단 도구 모음도 사용할 수 있는 P2P 설정·대기실·종료 다이얼로그를 만듭니다. */
export function createRoomCard({
  testId,
  closeLabel,
  onClose,
  signal,
}: CreateRoomCardOptions): HoldemRoomCard {
  const element = createElement("section", holdemSurfaces.roomCard, "", testId);
  const header = createDialogHeader({
    titleId: `holdem-${testId}-title-${++nextRoomCardId}`,
    titleClassName: "holdem-p2p-title",
    closeLabel,
    closeTestId: "p2p-close",
    onClose,
    signal,
  });
  element.setAttribute("role", "dialog");
  element.setAttribute("aria-labelledby", header.title.id);
  element.append(header.element);

  return {
    element,
    title: header.title,
    closeButton: header.closeButton,
    setCloseLabel: header.setCloseLabel,
  };
}
