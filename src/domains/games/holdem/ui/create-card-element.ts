import type { Card, Suit } from "../types/card.ts";
import { formatCardCode } from "./format-card-code.ts";

const suitPaths = {
  hearts: "M12 22C9 19 1 13 1 7.5A5.8 5.8 0 0 1 12 5A5.8 5.8 0 0 1 23 7.5C23 13 15 19 12 22Z",
  diamonds: "M12 0 21 12 12 24 3 12Z",
  spades:
    "M12 1C9 4 1 10 1 15A5.5 5.5 0 0 0 11 18Q11 21 8 23H16Q13 21 13 18A5.5 5.5 0 0 0 23 15C23 10 15 4 12 1Z",
  clubs:
    "M9 11A5.5 5.5 0 1 1 15 11A5.5 5.5 0 1 1 13 18Q13 21 16 23H8Q11 21 11 18A5.5 5.5 0 1 1 9 11Z",
} satisfies Record<Suit, string>;

const cardClasses =
  "holdem-card flex aspect-5/7 flex-col items-center justify-center rounded-sm border leading-[1.1] font-[750]";
const compactCard =
  "holdem-card--compact w-9 text-base [@media(max-width:640px)]:w-[clamp(1.75rem,8vw,2.25rem)] [@media(max-width:640px)]:text-[0.8125rem]";
const fullCard = [
  "w-full text-[clamp(1.125rem,5vw,1.875rem)]",
  "in-[.holdem-player]:w-[clamp(3.125rem,5vw,4.5rem)] in-[.holdem-player]:text-[clamp(1.25rem,2.25vw,1.875rem)]",
  "[@media(max-width:640px)]:in-[.holdem-player]:w-14.5 [@media(max-width:640px)]:in-[.holdem-player]:text-[1.5rem]",
].join(" ");

/** Creates a face or an opaque back without exposing hidden card details. */
export function createCardElement(
  card: Card | null,
  options: {
    readonly isWinner?: boolean;
    readonly isCompact?: boolean;
    readonly isDealt?: boolean;
  } = {},
): HTMLElement {
  const face = document.createElement("span");
  face.className = `${cardClasses} ${options.isCompact ? compactCard : fullCard}`;
  face.setAttribute("role", "img");
  face.lang = "en";

  const isDealt = Boolean(options.isDealt);
  const isWinner = card !== null && Boolean(options.isWinner);
  if (isDealt) {
    face.classList.add("holdem-card--dealt");
  }
  if (isWinner) {
    face.classList.add("holdem-card--winner");
  }

  if (isDealt && isWinner) {
    face.classList.add(
      "motion-safe:[animation:holdem-card-deal_var(--duration-slow)_var(--ease-out)_var(--deal-delay,0ms)_both,holdem-winner-lift_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    );
  } else if (isDealt) {
    face.classList.add(
      "motion-safe:animate-[holdem-card-deal_var(--duration-slow)_var(--ease-out)_var(--deal-delay,0ms)_both]",
    );
  } else if (isWinner) {
    face.classList.add(
      "motion-safe:animate-[holdem-winner-lift_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    );
  }

  if (card === null) {
    face.classList.add(
      "holdem-card--back",
      "border-[#fff]",
      "dark:border-[#f4f5f7]",
      "[--card-back:#22252d]",
      "dark:[--card-back:#2c303a]",
      "bg-(--card-back)",
      "bg-[repeating-linear-gradient(45deg,rgb(255_255_255/16%)_0_1px,transparent_1px_5px)]",
      "[box-shadow:inset_0_0_0_2px_var(--card-back),inset_0_0_0_3px_rgb(255_255_255/50%),var(--card-shadow)]",
    );
    face.setAttribute("aria-label", "Face down");
    return face;
  }

  const rank = formatCardCode(card).slice(0, -1);
  face.textContent = rank;
  face.setAttribute("aria-label", `${rank} of ${card.suit}`);
  face.classList.add("bg-[#fff]", "dark:bg-[#f4f5f7]");
  if (isWinner) {
    face.classList.add(
      "-translate-y-[6px]",
      "border-ink",
      "shadow-[0_0_0_2px_var(--ink),0_8px_18px_rgb(0_0_0/16%)]",
    );
  } else {
    face.classList.add("border-[#14171f]/16", "shadow-card");
  }

  const isRed = card.suit === "hearts" || card.suit === "diamonds";
  if (isRed) {
    face.classList.add("holdem-card--red", "text-[#525866]");
  } else {
    face.classList.add("text-[#14171f]");
  }

  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("class", "size-[1em] overflow-visible");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", suitPaths[card.suit]);
  if (isRed) {
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "2.15");
    path.setAttribute("stroke-linejoin", "round");
  } else {
    path.setAttribute("fill", "currentColor");
  }
  icon.append(path);
  face.append(icon);
  return face;
}
