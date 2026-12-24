// cspell:words preflop
import { SUITS } from "../constants/holdem.ts";
import type { Suit } from "../types/card.ts";
import type { HandHint, HandHintDraw } from "../types/hand-hint.ts";
import { createElement } from "./create-element.ts";
import { formatHandSummary } from "./format-hand-summary.ts";
import type { HoldemLabels, HoldemTermKey } from "./get-holdem-labels.ts";

const symbols = { spades: "♠", hearts: "♥", diamonds: "♦", clubs: "♣" } satisfies Record<
  Suit,
  string
>;
const chipClasses =
  "inline-flex items-center rounded-xs border bg-canvas px-1 py-0.5 font-mono text-xs leading-none font-semibold";
const chipLimit = 12;

function suitColor(suit: Suit) {
  return suit === "hearts" || suit === "diamonds" ? "text-danger" : "text-ink";
}

function odds(count: number, probability: number, labels: HoldemLabels) {
  return `${count} ${labels.hint.outsLabel} · ${(probability * 100).toFixed(1)}%`;
}

/** Keeps labels without a glossary entry out of the tab order. */
function termLabel(term: HoldemTermKey | null, classes: string, text: string) {
  if (term === null) {
    return createElement("span", classes, text);
  }

  const button = createElement(
    "button",
    `${classes} cursor-help border-0 p-0 underline decoration-ink-muted/65 decoration-dotted underline-offset-[2px] hover:decoration-current`,
    text,
  );
  button.type = "button";
  button.dataset.term = term;
  return button;
}

/** Shows the first draw before the flop and distinct improvement outs on the flop and turn. */
function renderTotal(hint: HandHint, labels: HoldemLabels) {
  const classes = "holdem-tracker-total shrink-0 font-semibold";

  if (hint.street === "preflop") {
    const draw = hint.draws[0];
    return termLabel(
      draw ? "table:outs" : null,
      `${classes} text-ink-muted`,
      draw ? odds(draw.outs.length, draw.probability, labels) : "",
    );
  }
  if (hint.street !== "river" && hint.totalUniqueOuts > 0) {
    return termLabel(
      "table:outs",
      `${classes} text-caution`,
      odds(hint.totalUniqueOuts, hint.totalImproveProbability, labels),
    );
  }

  const message = hint.street === "river" ? labels.hint.riverLocked : labels.hint.noDraws;
  return createElement("span", `${classes} text-ink-muted`, message);
}

/** Keeps the full odds visible even when the card preview is capped. */
function renderDraw(draw: HandHintDraw, labels: HoldemLabels) {
  const item = createElement("li", "holdem-tracker-draw flex flex-col gap-1");
  const row = createElement("div", "flex items-baseline justify-between gap-2");
  row.append(
    termLabel(
      `category:${draw.category}`,
      "holdem-tracker-category min-w-0 truncate text-left font-semibold text-ink",
      labels.categories[draw.category],
    ),
    termLabel(
      "table:outs",
      "holdem-tracker-odds shrink-0 text-ink-muted",
      odds(draw.outs.length, draw.probability, labels),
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

/** Renders the viewer's hand, fixed-height draw list and unseen suit counts, including between hands. */
export function renderDeckTracker(hint: HandHint | null, labels: HoldemLabels): HTMLElement {
  const tracker = createElement(
    "section",
    "holdem-tracker rounded-lg border border-line-strong bg-elevated p-3 text-xs/[1.4] tabular-nums max-sm:p-2.5",
    "",
    "tracker",
  );
  const copy = labels.hint;
  tracker.setAttribute("aria-label", copy.trackerTitle);

  const header = createElement(
    "div",
    "holdem-tracker-header flex items-baseline justify-between gap-2",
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
    ),
  );

  const current = createElement(
    "div",
    "holdem-tracker-current mt-2 flex min-h-7 items-center justify-between gap-2 rounded-sm border border-line bg-panel px-2.5 py-1",
  );
  if (hint) {
    const handTerm: HoldemTermKey | null =
      hint.street === "preflop" && hint.preflopShape !== null
        ? `shape:${hint.preflopShape}`
        : hint.currentCategory !== null
          ? `category:${hint.currentCategory}`
          : null;
    current.append(
      termLabel(
        handTerm,
        "holdem-tracker-hand min-w-0 truncate text-left font-bold text-ink",
        formatHandSummary(hint, labels),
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
    const list = createElement("ol", "holdem-tracker-list flex flex-col gap-2");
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
