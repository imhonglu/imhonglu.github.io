// cspell:words preflop
import type { Rank, Suit } from "../types/card.ts";
import type { HandHint } from "../types/hand-hint.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";

const suitSymbols = { spades: "♠", hearts: "♥", diamonds: "♦", clubs: "♣" } satisfies Record<
  Suit,
  string
>;

function rank(value: Rank): string {
  return ["T", "J", "Q", "K", "A"][value - 10] ?? String(value);
}

/** Formats the starting shape or made hand as one localized line without kickers. */
export function formatHandSummary(hint: HandHint, labels: HoldemLabels): string {
  const { street, preflopShape, currentCategory, currentRanks, currentSuit } = hint;
  const first = currentRanks[0];

  if (street === "preflop" && preflopShape !== null) {
    const shape = labels.hint.preflopShapes[preflopShape];
    if (first === undefined) {
      return shape;
    }

    const ranks = preflopShape === "pocket-pair" ? rank(first) : currentRanks.map(rank).join("·");
    return `${shape} · ${ranks}`;
  }

  if (currentCategory === null) {
    return "";
  }

  const category = labels.categories[currentCategory];
  const suit = currentSuit ? suitSymbols[currentSuit] : "";
  if (currentCategory === "royal-flush") {
    return suit ? `${category} · ${suit}` : category;
  }
  if (first === undefined) {
    return category;
  }

  switch (currentCategory) {
    case "flush":
    case "straight-flush":
      return `${category} · ${rank(first)}${suit}`;
    case "two-pair":
    case "full-house":
      return `${category} · ${currentRanks.map(rank).join("·")}`;
    default:
      return `${category} · ${rank(first)}`;
  }
}
