const buttonBase = [
  "cursor-pointer",
  "[transition-property:translate,scale,color,background-color,border-color] [transition-duration:var(--duration-fast),var(--duration-fast),var(--duration-normal),var(--duration-normal),var(--duration-normal)] ease-out",
  "motion-safe:enabled:active:translate-y-px motion-safe:enabled:active:scale-[0.975] motion-reduce:transition-none",
  "disabled:cursor-default disabled:border-line disabled:bg-panel disabled:text-ink-muted",
].join(" ");
const textButton = `${buttonBase} py-2 wrap-anywhere`;
const standardButton = `${textButton} min-h-[44px] min-w-0 rounded-lg border px-3 font-semibold`;
const actionButton = `${textButton} min-h-[48px] min-w-11 rounded-lg px-3 max-sm:px-2 max-sm:text-xs`;
const neutralHover = "enabled:hover:border-ink enabled:hover:bg-panel";
const toolbarIcon = `${buttonBase} inline-flex size-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border p-0 font-semibold text-ink-muted ${neutralHover} enabled:hover:text-ink`;
const secondaryButton = `${standardButton} border-control bg-elevated text-ink ${neutralHover}`;
const primaryColors = "border-ink bg-ink text-canvas enabled:hover:bg-ink/90";
const pressedColors =
  "aria-pressed:bg-ink aria-pressed:text-canvas aria-pressed:enabled:hover:bg-ink/90 aria-pressed:enabled:hover:text-canvas";
const segmentButton = [
  textButton,
  "min-h-[38px] min-w-[42px] rounded-sm border border-transparent bg-transparent px-2 font-semibold text-ink-muted",
  "enabled:hover:bg-elevated enabled:hover:text-ink",
  pressedColors,
  "max-md:min-h-[44px] max-md:min-w-[44px] max-sm:flex-auto",
].join(" ");

/** 홀덤 조작 버튼, 설정 토글, 세그먼트 트랙에 쓰는 공통 스타일을 정의합니다. */
export const holdemButtons = {
  base: textButton,
  secondary: secondaryButton,
  preferenceToggle: `${textButton} inline-flex min-h-[44px] min-w-0 items-center justify-center gap-2 rounded-lg border border-control bg-elevated px-2 font-semibold text-ink-muted ${neutralHover} enabled:hover:text-ink aria-pressed:border-ink aria-pressed:enabled:hover:border-ink ${pressedColors}`,
  /** 설정과 규칙 버튼의 펼침 상태를 표시합니다. */
  toolbarUtility: `${toolbarIcon} border-control bg-elevated aria-expanded:border-ink aria-expanded:bg-panel aria-expanded:text-ink`,
  /** 음소거하면 버튼 배경과 아이콘의 대비를 낮춥니다. */
  soundToggle: `${toolbarIcon} border-line bg-panel aria-pressed:border-control aria-pressed:bg-elevated aria-pressed:text-ink aria-pressed:enabled:hover:border-ink aria-pressed:enabled:hover:bg-panel`,
  primary: `${standardButton} ${primaryColors}`,
  iconClose: `${buttonBase} inline-flex size-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-transparent bg-transparent p-0 text-ink-muted enabled:hover:bg-panel enabled:hover:text-ink`,
  dangerSolid: `${standardButton} border-danger bg-danger text-canvas enabled:hover:bg-danger/90`,
  ghost: `${actionButton} flex-none border border-dashed border-line-strong bg-transparent font-medium text-ink-muted sm:min-w-26 ${neutralHover} enabled:hover:text-ink`,
  checkOrCall: `${actionButton} flex-1 border-[1.5px] border-ink bg-elevated font-bold text-ink ${neutralHover}`,
  betOrRaise: `${actionButton} flex-[1.35] border font-extrabold ${primaryColors}`,
  allIn: `${actionButton} flex-none border-2 border-danger bg-danger-surface font-extrabold text-danger enabled:hover:border-danger enabled:hover:bg-danger enabled:hover:text-canvas sm:min-w-26`,
  segment: segmentButton,
  track: "flex flex-wrap items-center gap-0.5 rounded-lg bg-panel p-1",
};
