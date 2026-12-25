import type { SeatTableView } from "../types/game.ts";
import { createElement } from "./create-element.ts";
import { formatDecisionText } from "./format-decision-text.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";

/**
 * 최근 행동을 최신순으로 최대 12개까지 표시합니다.
 *
 * @param isTransitionEnabled - 같은 핸드에 새 행동이 추가된 경우에만 `transition.latestAction !== null`을 전달해 첫 항목을 강조합니다.
 */
export function renderActionHistory(
  list: HTMLOListElement,
  view: Pick<SeatTableView, "log">,
  labels: HoldemLabels,
  isTransitionEnabled: boolean,
) {
  const { log } = view;
  list.replaceChildren();

  if (log.length === 0) {
    list.append(createElement("li", "holdem-empty-log truncate text-ink-muted", labels.emptyLog));
  }

  for (const [index, entry] of log.slice(-12).reverse().entries()) {
    const entryStyle =
      index === 0 && isTransitionEnabled
        ? "holdem-entry--latest font-semibold text-ink motion-safe:animate-[holdem-entry-in_var(--duration-normal)_var(--ease-out)]"
        : "text-ink-muted";
    const line = createElement(
      "li",
      `holdem-entry grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-baseline gap-1 whitespace-nowrap ${entryStyle}`,
    );
    const street = createElement(
      "span",
      "holdem-log-street truncate",
      labels.streets[entry.street],
    );
    street.dataset.term = `street:${entry.street}`;
    street.dataset.focusKey = `history:${index}`;
    street.dataset.termMode = "hover";
    line.append(
      street,
      createElement("span", "holdem-name truncate", entry.actorName),
      createElement("span", "holdem-decision shrink-0", formatDecisionText(entry, labels)),
    );
    list.append(line);
  }
}
