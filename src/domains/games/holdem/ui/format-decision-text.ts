import type { ActionLogEntry } from "../types/game.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";

/** 베팅과 레이즈는 이번 라운드의 총 베팅액을, 그 외 행동은 해당 행동으로 추가한 칩 수를 표시합니다. */
export function formatDecisionText(entry: ActionLogEntry, labels: HoldemLabels): string {
  const { action, chipsDelta } = entry;
  const amount = "amount" in action ? action.amount : chipsDelta;
  return `${labels.actions[action.type]}${amount > 0 ? ` ${amount}` : ""}`;
}
