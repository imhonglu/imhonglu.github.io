/** 홀덤 모달·패널 제목, 마이크로 라벨, 칩 금액 표시에 쓰는 공통 타이포그래피 스타일입니다. */
export const holdemTypography = {
  cardTitle: "text-xl leading-[1.32] font-semibold tracking-[-0.02em] text-balance break-keep",
  panelTitle: "text-sm leading-snug font-bold",
  microLabel: "text-xs leading-[1.4] font-medium tracking-[0.02em]",
  chipAmount:
    "inline-flex items-center gap-[0.4em] before:m-[2px] before:size-[0.7em] before:flex-none before:rounded-full before:border before:border-dashed before:border-current before:outline before:outline-offset-1 before:outline-current",
} as const;
