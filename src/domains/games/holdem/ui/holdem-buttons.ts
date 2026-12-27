const buttonBase = [
  "cursor-pointer py-[0.45rem] wrap-anywhere",
  "[transition-property:translate,scale,color,background-color,border-color,box-shadow] [transition-duration:var(--duration-fast),var(--duration-fast),var(--duration-normal),var(--duration-normal),var(--duration-normal),var(--duration-normal)] ease-[ease]",
  "motion-safe:enabled:active:translate-y-px motion-safe:enabled:active:scale-[0.975] motion-reduce:transition-none",
  "disabled:cursor-default disabled:border-line disabled:bg-panel disabled:text-ink-muted",
].join(" ");
const neutralHover = "enabled:hover:border-ink enabled:hover:shadow-[inset_0_0_0_1px_currentColor]";
const neutralButton = `${buttonBase} ${neutralHover}`;
const standardButton = `${neutralButton} min-h-[44px] min-w-0 rounded-lg border px-3.5 font-semibold`;
const actionButton = `${buttonBase} min-h-[48px] min-w-0 flex-auto rounded-lg px-2.5 max-sm:px-1.5 max-sm:text-xs`;
const segmentButton = [
  neutralButton,
  "min-h-[38px] min-w-[42px] rounded-sm border border-transparent bg-transparent px-2 font-semibold text-ink-muted",
  "aria-pressed:bg-ink aria-pressed:text-canvas",
  "max-md:min-h-[44px] max-md:min-w-[44px] max-sm:flex-auto",
].join(" ");

/** 홀덤 조작 버튼, 설정 토글, 세그먼트 트랙에 쓰는 공통 스타일을 정의합니다. */
export const holdemButtons = {
  base: neutralButton,
  secondary: `${standardButton} border-control bg-elevated text-ink`,
  compactSecondary: `${neutralButton} min-h-[44px] min-w-0 rounded-lg border border-control bg-elevated px-3 font-semibold text-ink`,
  preferenceToggle: `${neutralButton} inline-flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-control bg-elevated px-2 font-semibold text-ink-muted aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-canvas`,
  primary: `${standardButton} border-ink bg-ink text-canvas`,
  ghost: `${actionButton} ${neutralHover} border border-control bg-transparent font-semibold text-ink-muted`,
  checkOrCall: `${actionButton} ${neutralHover} border border-control bg-elevated font-semibold text-ink`,
  betOrRaise: `${actionButton} ${neutralHover} border border-ink bg-ink font-semibold text-canvas`,
  allIn: `${actionButton} border-2 border-danger bg-danger-surface font-extrabold text-danger shadow-[inset_0_0_0_2px_var(--danger-surface),inset_0_0_0_3px_var(--danger)] enabled:hover:border-danger enabled:hover:bg-danger enabled:hover:text-canvas enabled:hover:shadow-none`,
  segment: segmentButton,
  track: "flex flex-wrap items-center gap-0.5 rounded-lg bg-panel p-1",
};
