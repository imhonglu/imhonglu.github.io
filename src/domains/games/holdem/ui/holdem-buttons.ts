const buttonBase = [
  "cursor-pointer py-[0.45rem] wrap-anywhere",
  "[transition-property:translate,scale,color,background-color,border-color,box-shadow] [transition-duration:var(--duration-fast),var(--duration-fast),var(--duration-normal),var(--duration-normal),var(--duration-normal),var(--duration-normal)] ease-[ease]",
  "enabled:hover:border-ink enabled:hover:shadow-[inset_0_0_0_1px_currentColor]",
  "motion-safe:enabled:active:translate-y-px motion-safe:enabled:active:scale-[0.975] motion-reduce:transition-none",
  "disabled:cursor-default disabled:border-line disabled:bg-panel disabled:text-ink-muted",
].join(" ");
const standardButton = `${buttonBase} min-h-[44px] min-w-0 rounded-md border px-3.5 font-semibold`;
const actionButton = `${buttonBase} min-h-[48px] min-w-0 flex-auto rounded-md px-2.5 [@media(max-width:640px)]:px-1.5 [@media(max-width:640px)]:text-[0.8125rem]`;
const segmentButton = [
  buttonBase,
  "min-h-[38px] min-w-[42px] rounded-sm border border-transparent bg-transparent px-2 font-semibold text-ink-muted",
  "aria-pressed:bg-ink aria-pressed:text-canvas",
  "mobile:min-h-[44px] mobile:min-w-[44px] [@media(max-width:640px)]:flex-auto",
].join(" ");

/** Shared styles for Hold'em controls and the chip rings beside stack and pot amounts. */
export const holdemButtons = {
  base: buttonBase,
  secondary: `${standardButton} border-control bg-elevated text-ink`,
  primary: `${standardButton} border-ink bg-ink text-canvas`,
  ghost: `${actionButton} border border-control bg-transparent font-semibold text-ink-muted`,
  action: actionButton,
  checkOrCall: `${actionButton} border border-control bg-elevated font-semibold text-ink`,
  segment: segmentButton,
  track: "flex flex-wrap items-center gap-0.5 rounded-md bg-panel p-[3px]",
  chipAmount:
    "inline-flex items-center gap-[0.4em] before:m-[2px] before:size-[0.7em] before:flex-none before:rounded-[50%] before:border before:border-dashed before:border-current before:outline before:outline-offset-1 before:outline-current before:content-['']",
};
