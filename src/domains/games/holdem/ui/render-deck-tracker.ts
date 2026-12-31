// cspell:words preflop
import { SUITS, type Suit } from "../constants/cards.ts";
import type { HandHint, HandHintDraw } from "../types/hand-hint.ts";
import type { HoldemTermKey } from "../types/holdem-term-key.ts";
import { createCardChip } from "./create-card-chip.ts";
import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import { createTermButton } from "./create-term-button.ts";
import { formatHandSummary } from "./format-hand-summary.ts";
import { getHandTermKey } from "./get-hand-term-key.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";
import { HOLDEM_TRACKER_TERM_TARGET } from "./holdem-touch-targets.ts";
import { holdemTypography } from "./holdem-typography.ts";
import { selectTrackerSummary } from "./select-tracker-summary.ts";

const symbols = { spades: "♠", hearts: "♥", diamonds: "♦", clubs: "♣" } satisfies Record<
  Suit,
  string
>;
const chipClasses = "inline-flex items-center bg-canvas px-1.5 py-0.5";
const chipLimit = 12;

function isRedSuit(suit: Suit) {
  return suit === "hearts" || suit === "diamonds";
}

function formatOdds(count: number, probability: number, labels: HoldemLabels) {
  const outs = `${count} ${labels.hint.outsLabel}`;
  const percent = `${(probability * 100).toFixed(1)}%`;

  return { outs, percent, label: `${outs} · ${percent}` };
}

/** 용어 설명이 있는 항목만 버튼으로 표시해 키보드로 이동할 수 있게 합니다. */
function termLabel(
  term: HoldemTermKey | null,
  classes: string,
  text: string,
  focusKey: string,
  ...children: HTMLElement[]
) {
  if (term === null) {
    return createElement("span", classes, text);
  }

  const button = createTermButton(
    term,
    `${classes} ${HOLDEM_TRACKER_TERM_TARGET} cursor-help border-0 p-0 underline decoration-ink-muted/65 decoration-dotted underline-offset-[2px] hover:decoration-current`,
  );
  button.dataset.focusKey = focusKey;

  if (children.length > 0) {
    button.setAttribute("aria-label", text);
    button.append(...children);
  } else {
    // 버튼 바깥의 터치 영역을 유지하려고 안쪽 문구에만 말줄임을 적용합니다.
    button.append(createElement("span", "block truncate", text));
  }

  return button;
}

/** 프리플롭에서는 첫 드로우의 아웃을, 플롭과 턴에서는 중복을 뺀 전체 아웃을 표시합니다. */
function renderTotal(hint: HandHint, labels: HoldemLabels) {
  const classes = "holdem-tracker-total shrink-0";
  const summary = selectTrackerSummary(hint);

  if (summary === null) {
    const message =
      hint.street === "preflop"
        ? ""
        : hint.street === "river"
          ? labels.hint.riverLocked
          : labels.hint.noDraws;

    return createElement("span", `${classes} font-semibold text-ink-muted`, message);
  }

  const { outs, percent, label } = formatOdds(summary.outs, summary.probability, labels);

  return termLabel(
    "table:outs",
    `${classes} inline-flex items-baseline gap-1.5`,
    label,
    "tracker:total",
    createElement("span", "holdem-tracker-outs-count text-xs font-medium text-ink-muted", outs),
    createElement(
      "strong",
      "holdem-tracker-prob text-sm leading-none font-bold text-ink tabular-nums",
      percent,
    ),
  );
}

/** 아웃을 일부만 보여 줄 때도 전체 아웃 수와 족보를 완성할 확률을 표시합니다. */
function renderDraw(draw: HandHintDraw, labels: HoldemLabels) {
  const isHighlighted = draw.probability >= 0.25;
  const item = createElement("li", "holdem-tracker-draw flex flex-col gap-1");
  const row = createElement("div", "flex items-baseline justify-between gap-2");
  row.append(
    termLabel(
      `category:${draw.category}`,
      "holdem-tracker-category min-w-0 text-left font-semibold text-ink",
      labels.categories[draw.category],
      `tracker:draw:${draw.category}`,
    ),
    termLabel(
      "table:outs",
      `holdem-tracker-odds shrink-0 ${isHighlighted ? "font-bold text-ink" : "text-ink-muted"}`,
      formatOdds(draw.outs.length, draw.probability, labels).label,
      `tracker:odds:${draw.category}`,
    ),
  );

  const bar = createElement(
    "div",
    "holdem-tracker-bar h-1.5 w-full overflow-hidden rounded-full bg-line/70",
  );
  bar.setAttribute("aria-hidden", "true");
  const fill = createElement(
    "span",
    `block h-full rounded-full ${isHighlighted ? "bg-ink" : "bg-ink-muted"}`,
  );
  fill.style.width = `${Math.min(100, Math.max(2, Math.round(draw.probability * 100)))}%`;
  bar.append(fill);

  const preview = createElement("div", "sm:flex sm:flex-wrap sm:items-center sm:gap-1");
  const outs = createElement("div", "holdem-tracker-outs flex flex-wrap gap-1 sm:contents");
  const chips = draw.outs.map(({ rank, suit }) => {
    const rankLabel = ["T", "J", "Q", "K", "A"][rank - 10] ?? String(rank);

    return createCardChip({
      text: rankLabel + symbols[suit],
      isRed: isRedSuit(suit),
      className: `holdem-out-chip ${chipClasses} border-line-strong/80`,
    });
  });
  outs.append(...chips.slice(0, chipLimit));
  preview.append(outs);
  const remaining = chips.slice(chipLimit);

  if (remaining.length > 0) {
    const toggle = createHoldemButton({
      className: `holdem-out-more ${chipClasses} cursor-pointer justify-center rounded-sm border border-control font-mono text-xs leading-none font-semibold text-ink-muted hover:border-ink hover:text-ink max-sm:mt-1 max-sm:min-h-[44px] max-sm:min-w-[44px]`,
      label: "",
      onClick: () => setExpanded(toggle.getAttribute("aria-expanded") !== "true"),
    });
    preview.append(toggle);

    const setExpanded = (isExpanded: boolean) => {
      if (isExpanded) {
        outs.append(...remaining);
      } else {
        for (const chip of remaining) {
          chip.remove();
        }
      }

      toggle.setAttribute("aria-expanded", String(isExpanded));
      toggle.setAttribute("aria-label", isExpanded ? labels.showLessOuts : labels.showAllOuts);
      toggle.textContent = isExpanded ? labels.showLessOuts : `+${remaining.length}`;
    };

    setExpanded(false);
  }

  item.append(row, bar, preview);

  return item;
}

/**
 * 현재 패와 드로우 목록, 무늬별 남은 카드 수를 덱 트래커에 표시합니다.
 *
 * @param hint - 핸드 사이에 `null`을 전달하면 데스크톱에서 목록 높이를 유지하고 안내 문구를 표시합니다.
 */
export function renderDeckTracker(hint: HandHint | null, labels: HoldemLabels): HTMLElement {
  const tracker = createElement(
    "section",
    `holdem-tracker ${holdemSurfaces.railPanel} text-xs/[1.4] tabular-nums`,
    "",
    "tracker",
  );
  const copy = labels.hint;
  tracker.setAttribute("aria-label", copy.trackerTitle);

  const header = createElement(
    "div",
    "holdem-tracker-header flex items-baseline justify-between gap-2 max-sm:pb-2",
  );
  header.append(
    createElement(
      "strong",
      `holdem-tracker-title ${holdemTypography.panelTitle} text-ink`,
      copy.trackerTitle,
    ),
    termLabel(
      hint ? "table:unseen" : null,
      "holdem-tracker-unseen text-xs text-ink-muted",
      hint ? `${copy.unseenPrefix}${hint.unseenCount}${copy.unseenSuffix}` : "",
      "tracker:unseen",
    ),
  );

  const current = createElement(
    "div",
    "holdem-tracker-current mt-2 flex min-h-7 items-center justify-between gap-2 rounded-md border border-line bg-panel px-2.5 py-1.5",
  );

  if (hint) {
    current.append(
      termLabel(
        getHandTermKey(hint),
        "holdem-tracker-hand min-w-0 text-left font-bold text-ink",
        formatHandSummary(hint, labels),
        "tracker:hand",
      ),
      renderTotal(hint, labels),
    );
  } else {
    current.append(createElement("span", "holdem-tracker-empty text-ink-muted", copy.trackerEmpty));
  }

  const draws = createElement(
    "div",
    "holdem-tracker-draws mt-2 flex flex-col gap-2 overflow-y-auto pr-0.5 pb-1 max-lg:h-auto max-lg:max-h-56 lg:h-46",
  );

  if (hint && hint.draws.length > 0) {
    // 스크롤 영역의 가장자리에서 용어 버튼의 터치 영역이 잘리지 않도록 여백을 둡니다.
    const list = createElement(
      "ol",
      "holdem-tracker-list flex flex-col gap-2 max-sm:gap-2.5 max-sm:px-1 max-sm:pt-2.5",
    );

    for (const draw of hint.draws) {
      list.append(renderDraw(draw, labels));
    }

    draws.append(list);
  } else {
    const message = !hint
      ? copy.trackerEmpty
      : hint.street === "river"
        ? copy.riverLocked
        : copy.noDraws;
    draws.append(
      createElement("p", "holdem-tracker-placeholder m-auto text-center text-ink-muted", message),
    );
  }

  const deck = createElement("div", "holdem-tracker-deck mt-2 border-t border-line pt-2");
  const suitsHeader = createElement(
    "div",
    "holdem-tracker-suits-header mb-1.5 flex items-baseline justify-between gap-2",
  );
  suitsHeader.append(
    termLabel(
      hint ? "table:remaining-suits" : null,
      "holdem-tracker-suits-label text-xs font-medium text-ink-muted",
      copy.remainingSuitsLabel,
      "tracker:remaining-suits",
    ),
  );

  const suits = createElement(
    "div",
    "holdem-tracker-suits grid grid-cols-4 gap-1 text-center font-mono text-xs tabular-nums",
  );

  for (const suit of SUITS) {
    suits.append(
      createElement(
        "span",
        `rounded-md bg-panel py-1 font-semibold ${isRedSuit(suit) ? "text-danger" : "text-ink"}`,
        `${symbols[suit]} ${hint?.remainingSuits[suit] ?? "-"}`,
      ),
    );
  }

  deck.append(suitsHeader, suits);
  tracker.append(header, current, draws, deck);

  return tracker;
}
