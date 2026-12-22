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

/** Creates a face or an opaque back without exposing hidden card details. */
export function createCardElement(
  card: Card | null,
  options: { readonly isWinner?: boolean; readonly isCompact?: boolean } = {},
): HTMLElement {
  const face = document.createElement("span");
  face.className = "holdem-card";
  face.setAttribute("role", "img");
  face.lang = "en";
  if (options.isCompact) {
    face.classList.add("holdem-card--compact");
  }

  if (card === null) {
    face.classList.add("holdem-card--back");
    face.setAttribute("aria-label", "Face down");
    return face;
  }

  const rank = formatCardCode(card).slice(0, -1);
  face.textContent = rank;
  face.setAttribute("aria-label", `${rank} of ${card.suit}`);
  if (options.isWinner) {
    face.classList.add("holdem-card--winner");
  }
  if (card.suit === "hearts" || card.suit === "diamonds") {
    face.classList.add("holdem-card--red");
  }

  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", suitPaths[card.suit]);
  path.setAttribute("fill", "currentColor");
  icon.append(path);
  face.append(icon);
  return face;
}
