import type { ActionLogEntry } from "../types/game.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";

/** Formats bets and raises as street totals and other decisions as chips contributed. */
export function formatDecisionText(entry: ActionLogEntry, labels: HoldemLabels): string {
  const { action, chipsDelta } = entry;
  const amount = "amount" in action ? action.amount : chipsDelta;
  return `${labels.actions[action.type]}${amount > 0 ? ` ${amount}` : ""}`;
}
