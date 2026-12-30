const frame = "rounded-2xl border border-line-strong";
const elevated = `${frame} bg-elevated`;
const modalCard = `${elevated} text-ink shadow-modal`;

/** 홀덤 보드·사이드 패널·모달·방 카드의 공통 표면과 배치 정책을 정의합니다. */
export const holdemSurfaces = {
  frame,
  elevated,
  railPanel: `${elevated} p-3`,
  modalCard,
  /** 설정 팝오버 카드에 쓰는 표면 스타일입니다. */
  popoverCard: `${elevated} shadow-modal p-3 text-ink`,
  roomCard: `${modalCard} holdem-p2p-card grid w-[min(100%,32rem)] grid-cols-1 gap-4 p-[clamp(1rem,3vw,1.75rem)] max-sm:gap-3 max-sm:p-4`,
  roomRow: "holdem-p2p-row flex flex-wrap items-end gap-2",
  compactRow: "flex flex-wrap items-center gap-2",
  hideInLobby: "group-has-[.holdem-overlay:not(:empty)]/app:hidden",
} as const;
