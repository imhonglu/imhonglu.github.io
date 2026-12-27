import { createElement } from "./create-element.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";
import { holdemTypography } from "./holdem-typography.ts";

/** 방 카드의 테스트 ID와 추가 스타일을 지정합니다. */
export interface CreateRoomCardOptions {
  /** `holdem-` 접두사를 제외한 테스트 ID입니다. */
  readonly testId: string;
  /** 추가 카드 클래스가 필요하면 지정합니다. */
  readonly className?: string;
}

/** 화면별 내용을 채울 방 카드와 제목 요소입니다. */
export interface HoldemRoomCard {
  readonly element: HTMLElement;
  readonly title: HTMLHeadingElement;
}

/** P2P 설정·대기실·종료 화면에서 공통으로 쓰는 방 카드와 제목을 만듭니다. */
export function createRoomCard({ testId, className }: CreateRoomCardOptions): HoldemRoomCard {
  const element = createElement(
    "section",
    className ? `${holdemSurfaces.roomCard} ${className}` : holdemSurfaces.roomCard,
    "",
    testId,
  );
  const title = createElement("h2", `holdem-p2p-title ${holdemTypography.cardTitle}`);
  element.append(title);

  return { element, title };
}
