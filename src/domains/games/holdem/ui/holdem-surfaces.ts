const frame = "rounded-2xl border border-line-strong";
const elevated = `${frame} bg-elevated`;

/** 홀덤 보드·사이드 패널·모달·방 카드의 공통 표면과 배치 정책을 정의합니다. */
export const holdemSurfaces = {
  frame,
  elevated,
  railPanel: `${elevated} p-3 max-sm:p-2.5`,
  modalCard: `${elevated} text-ink shadow-modal`,
  roomCard: `${elevated} holdem-p2p-card grid w-[min(100%,32rem)] grid-cols-1 gap-3.5 p-[clamp(1rem,3vw,1.75rem)] text-ink shadow-modal max-sm:gap-2.5 max-sm:p-3.5`,
  roomRow: "holdem-p2p-row flex flex-wrap items-end gap-2",
  compactRow: "flex flex-wrap items-center gap-2 max-sm:gap-1.5",
  hideInLobby: "group-has-[.holdem-overlay:not(:empty)]/app:hidden",
} as const;
