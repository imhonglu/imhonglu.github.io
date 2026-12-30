const touchPseudoBase = "relative max-sm:after:absolute max-sm:after:content-['']";
const touchMin44 = `${touchPseudoBase} max-sm:after:min-h-[44px] max-sm:after:min-w-[44px]`;

/** 모바일에서 용어 버튼의 최소 너비와 높이를 설정하고 터치 영역을 상하좌우로 넓힙니다. */
export const HOLDEM_TERM_TARGET = `${touchPseudoBase} max-sm:after:-inset-y-2.5 max-sm:after:-inset-x-1 max-sm:min-h-6 max-sm:min-w-9`;

/** 모바일에서 배지와 마커의 표시 크기를 유지하면서 터치 영역을 가로세로 각각 44px 이상으로 넓힙니다. */
export const HOLDEM_BADGE_TOUCH_TARGET = `${touchMin44} max-sm:after:-inset-2.5`;

/** 모바일에서 트래커 용어 버튼의 세로 패딩을 유지하면서 터치 영역을 가로세로 각각 44px 이상으로 넓힙니다. */
export const HOLDEM_TRACKER_TERM_TARGET = `${touchMin44} max-sm:py-1 max-sm:after:-inset-x-1 max-sm:after:-inset-y-2.5`;
