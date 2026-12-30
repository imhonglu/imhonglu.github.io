import type { PlayerAction, SeatTableView } from "../types/game.ts";
import { createElement } from "./create-element.ts";
import { formatDecisionText } from "./format-decision-text.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";

const decisionStyles = {
  "all-in": "font-bold text-danger",
  bet: "font-bold text-ink",
  raise: "font-bold text-ink",
  call: "font-medium text-ink",
  check: "font-medium text-ink",
  fold: "font-normal text-ink-muted",
} satisfies Record<PlayerAction["type"], string>;

/**
 * 최근 행동을 최신순으로 최대 12개까지 표시합니다.
 *
 * @param isTransitionEnabled - 같은 핸드에 새 행동이 추가된 경우에만 `transition.latestAction !== null`을 전달해 첫 항목을 강조합니다.
 */
export function renderActionHistory(
  list: HTMLOListElement,
  view: Pick<SeatTableView, "log"> & Partial<Pick<SeatTableView, "viewerSeatId">>,
  labels: HoldemLabels,
  isTransitionEnabled: boolean,
) {
  const { log } = view;
  list.replaceChildren();

  if (log.length === 0) {
    list.append(createElement("li", "holdem-empty-log truncate text-ink-muted", labels.emptyLog));
  }

  for (const [index, entry] of log.slice(-12).reverse().entries()) {
    const isLatest = index === 0 && isTransitionEnabled;
    const isViewer = view.viewerSeatId != null && entry.actorId === view.viewerSeatId;
    const line = createElement(
      "li",
      "holdem-entry grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-1.5 ps-2.5 pe-1.5 py-1 whitespace-nowrap",
    );

    if (isLatest) {
      line.className +=
        " holdem-entry--latest relative bg-panel/80 before:pointer-events-none before:absolute before:inset-y-1 before:start-0.5 before:w-0.5 before:rounded-full before:bg-caution motion-safe:animate-[holdem-entry-in_var(--duration-normal)_var(--ease-out)]";
    }

    if (isViewer) {
      line.classList.add("holdem-entry--viewer");
    }

    const nameStyle = isViewer
      ? "font-semibold text-ink"
      : isLatest
        ? "text-ink"
        : "text-ink-muted";
    const decisionStyle = decisionStyles[entry.action.type];
    const streetStyle = isLatest ? "border border-line/80 bg-elevated" : "bg-panel";
    const street = createElement(
      "span",
      `holdem-log-street inline-flex items-center justify-center truncate rounded-sm px-1.5 py-0.5 text-xs leading-none font-medium text-ink-muted ${streetStyle}`,
      labels.streets[entry.street],
    );
    street.dataset.term = `street:${entry.street}`;
    street.dataset.focusKey = `history:${index}`;
    street.dataset.termMode = "hover";
    line.append(
      street,
      createElement("span", `holdem-name truncate ${nameStyle}`, entry.actorName),
      createElement(
        "span",
        `holdem-decision shrink-0 tabular-nums ${decisionStyle}`,
        formatDecisionText(entry, labels),
      ),
    );
    list.append(line);
  }
}
