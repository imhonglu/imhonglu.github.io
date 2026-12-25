// cspell:words preflop
import { SUITS } from "../constants/holdem.ts";
import type { Suit } from "../types/card.ts";
import type { HandHint, HandHintDraw } from "../types/hand-hint.ts";
import type { HoldemTermKey } from "../types/holdem-term-key.ts";
import { createElement } from "./create-element.ts";
import { formatHandSummary } from "./format-hand-summary.ts";
import { getHandTermKey } from "./get-hand-term-key.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";

const symbols = { spades: "♠", hearts: "♥", diamonds: "♦", clubs: "♣" } satisfies Record<
  Suit,
  string
>;
const chipClasses =
  "inline-flex items-center rounded-sm border bg-canvas px-1 py-0.5 font-mono text-xs leading-none font-semibold";
const chipLimit = 12;

function suitColor(suit: Suit) {
  return suit === "hearts" || suit === "diamonds" ? "text-danger" : "text-ink";
}

function odds(count: number, probability: number, labels: HoldemLabels) {
  return `${count} ${labels.hint.outsLabel} · ${(probability * 100).toFixed(1)}%`;
}

/** 용어 설명이 있는 항목만 버튼으로 표시해 키보드로 이동할 수 있게 합니다. */
function termLabel(term: HoldemTermKey | null, classes: string, text: string, focusKey?: string) {
  if (term === null) {
    return createElement("span", classes, text);
  }

  const button = createElement(
    "button",
    `${classes} relative cursor-help border-0 p-0 underline decoration-ink-muted/65 decoration-dotted underline-offset-[2px] hover:decoration-current max-sm:py-1 max-sm:after:absolute max-sm:after:-inset-x-1 max-sm:after:-inset-y-2.5 max-sm:after:min-h-[44px] max-sm:after:min-w-[44px] max-sm:after:content-['']`,
  );
  button.type = "button";
  button.dataset.term = term;
  button.setAttribute("aria-expanded", "false");
  // 버튼 바깥의 터치 영역을 유지하려고 안쪽 문구에만 말줄임을 적용합니다.
  button.append(createElement("span", "block truncate", text));

  if (focusKey !== undefined) {
    button.dataset.focusKey = focusKey;
  }

  return button;
}

/** 프리플롭에서는 첫 드로우의 아웃을, 플롭과 턴에서는 중복을 뺀 전체 아웃을 표시합니다. */
function renderTotal(hint: HandHint, labels: HoldemLabels) {
  const classes = "holdem-tracker-total shrink-0 font-semibold";

  if (hint.street === "preflop") {
    const draw = hint.draws[0];

    return termLabel(
      draw ? "table:outs" : null,
      `${classes} text-ink-muted`,
      draw ? odds(draw.outs.length, draw.probability, labels) : "",
      "tracker:total",
    );
  }

  if (hint.street !== "river" && hint.totalUniqueOuts > 0) {
    return termLabel(
      "table:outs",
      `${classes} text-caution`,
      odds(hint.totalUniqueOuts, hint.totalImproveProbability, labels),
      "tracker:total",
    );
  }

  const message = hint.street === "river" ? labels.hint.riverLocked : labels.hint.noDraws;

  return createElement("span", `${classes} text-ink-muted`, message);
}

/** 아웃을 일부만 보여 줄 때도 전체 아웃 수와 족보를 완성할 확률을 표시합니다. */
function renderDraw(draw: HandHintDraw, labels: HoldemLabels) {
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
      "holdem-tracker-odds shrink-0 text-ink-muted",
      odds(draw.outs.length, draw.probability, labels),
      `tracker:odds:${draw.category}`,
    ),
  );

  const bar = createElement(
    "div",
    "holdem-tracker-bar h-1 w-full overflow-hidden rounded-full bg-panel",
  );
  bar.setAttribute("aria-hidden", "true");
  const fill = createElement(
    "span",
    `block h-full rounded-full ${draw.probability >= 0.25 ? "bg-caution" : "bg-ink-muted"}`,
  );
  fill.style.width = `${Math.min(100, Math.max(2, Math.round(draw.probability * 100)))}%`;
  bar.append(fill);

  const outs = createElement("div", "holdem-tracker-outs flex flex-wrap items-center gap-1");
  const chips = draw.outs.map(({ rank, suit }) => {
    const rankLabel = ["T", "J", "Q", "K", "A"][rank - 10] ?? String(rank);
    const chip = createElement(
      "span",
      `holdem-out-chip ${chipClasses} border-line ${suitColor(suit)}`,
      rankLabel + symbols[suit],
    );
    chip.lang = "en";

    return chip;
  });
  outs.append(...chips.slice(0, chipLimit));
  const remaining = chips.slice(chipLimit);

  if (remaining.length > 0) {
    const toggle = createElement(
      "button",
      `holdem-out-more ${chipClasses} cursor-pointer justify-center border-control text-ink-muted hover:border-ink hover:text-ink max-sm:min-h-[44px] max-sm:min-w-[44px]`,
    );
    toggle.type = "button";
    outs.append(toggle);

    const setExpanded = (isExpanded: boolean) => {
      if (isExpanded) {
        toggle.before(...remaining);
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
    toggle.addEventListener("click", () =>
      setExpanded(toggle.getAttribute("aria-expanded") !== "true"),
    );
  }

  item.append(row, bar, outs);

  return item;
}

/**
 * 현재 패와 드로우 목록, 수트별 미공개 카드 수를 덱트래커에 표시합니다.
 *
 * @param hint - 핸드 사이에 `null`을 전달하면 목록 높이를 유지하고 안내 문구를 표시합니다.
 */
export function renderDeckTracker(hint: HandHint | null, labels: HoldemLabels): HTMLElement {
  const tracker = createElement(
    "section",
    "holdem-tracker rounded-2xl border border-line-strong bg-elevated p-3 text-xs/[1.4] tabular-nums max-sm:p-2.5",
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
      "holdem-tracker-title text-sm leading-snug font-bold text-ink",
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
    "holdem-tracker-current mt-2 flex min-h-7 items-center justify-between gap-2 rounded-md border border-line bg-panel px-2.5 py-1",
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
    "holdem-tracker-draws mt-2 flex h-44 flex-col gap-2 overflow-y-auto pr-0.5",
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

  const suits = createElement(
    "div",
    "holdem-tracker-suits mt-2 grid grid-cols-4 gap-1 border-t border-line pt-2 text-center font-mono text-xs tabular-nums",
  );

  for (const suit of SUITS) {
    suits.append(
      createElement(
        "span",
        suitColor(suit),
        `${symbols[suit]} ${hint?.remainingSuits[suit] ?? "-"}`,
      ),
    );
  }

  tracker.append(header, current, draws, suits);

  return tracker;
}
