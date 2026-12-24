// cspell:words labelledby preflop
import { HOLDEM_HAND_EXAMPLES } from "../constants/hand-examples.ts";
import { createElement } from "./create-element.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";

const glossaryGroups = [
  ["streets", ["street:preflop", "street:flop", "street:turn", "street:river", "street:showdown"]],
  [
    "shapes",
    [
      "shape:pocket-pair",
      "shape:suited-connector",
      "shape:suited",
      "shape:connector",
      "shape:high-card",
    ],
  ],
  [
    "table",
    [
      "table:pot",
      "table:main-pot",
      "table:side-pot",
      "table:blinds",
      "table:dealer",
      "table:small-blind",
      "table:big-blind",
      "table:outs",
      "table:unseen",
    ],
  ],
] as const;

function renderFlow({ rules }: HoldemLabels) {
  const list = createElement("ol", "space-y-3");
  for (const [index, { term, summary }] of rules.flowItems.entries()) {
    const row = createElement("li", "flex gap-3 rounded-md border border-line p-3");
    const copy = createElement("div", "space-y-1");
    copy.append(
      createElement("h3", "font-semibold text-ink", term),
      createElement("p", "text-sm text-ink-muted", summary),
    );
    row.append(
      createElement(
        "span",
        "grid size-6 shrink-0 place-items-center rounded-full border border-line bg-panel text-xs font-bold tabular-nums",
        String(index + 1),
      ),
      copy,
    );
    list.append(row);
  }
  return list;
}

function renderHands({ categories, rules }: HoldemLabels) {
  const list = createElement("ol", "divide-y divide-line");
  for (const [index, { category, cards, coreCount }] of HOLDEM_HAND_EXAMPLES.entries()) {
    const row = createElement("li", "flex gap-2 py-3 first:pt-0 last:pb-0");
    const copy = createElement("div", "space-y-1.5");
    const chips = createElement("div", "flex flex-wrap gap-1");
    for (const [position, card] of cards.split(" ").entries()) {
      const surface =
        position < coreCount
          ? "border-caution bg-caution-surface dark:bg-canvas dark:ring-1 dark:ring-caution/50"
          : "border-line bg-canvas";
      const color = /[♥♦]/u.test(card) ? "text-danger" : "text-ink";
      const chip = createElement(
        "span",
        `rounded-xs border px-1.5 py-1 font-mono text-xs leading-none font-semibold ${surface} ${color}`,
        card,
      );
      chip.lang = "en";
      chips.append(chip);
    }
    copy.append(
      createElement("h3", "font-semibold text-ink", categories[category]),
      createElement("p", "text-xs text-ink-muted", rules.handDescriptions[category]),
      chips,
    );
    row.append(
      createElement(
        "span",
        "w-7 shrink-0 pt-0.5 font-mono text-xs text-ink-muted tabular-nums",
        `#${index + 1}`,
      ),
      copy,
    );
    list.append(row);
  }
  return list;
}

function renderActions({ rules }: HoldemLabels) {
  const content = createElement("div", "space-y-4");
  const actions = createElement("dl", "space-y-3");
  for (const { term, summary } of rules.actionItems) {
    const entry = createElement("div", "space-y-0.5");
    entry.append(
      createElement("dt", "font-semibold text-ink", term),
      createElement("dd", "text-sm text-ink-muted", summary),
    );
    actions.append(entry);
  }
  const shortcuts = createElement(
    "ul",
    "grid grid-cols-2 gap-1.5 border-t border-line pt-4 max-sm:grid-cols-1",
  );
  for (const { term, summary } of rules.shortcutItems) {
    const row = createElement("li", "flex items-center gap-2");
    row.append(
      createElement(
        "kbd",
        "shrink-0 rounded-xs border border-line-strong bg-panel px-1.5 py-0.5 font-mono text-xs font-semibold text-ink",
        term,
      ),
      createElement("span", "text-xs text-ink-muted", summary),
    );
    shortcuts.append(row);
  }
  content.append(actions, shortcuts);
  return content;
}

/** Groups table terms by topic in the order beginners encounter them. */
function renderGlossary({ rules, terms }: HoldemLabels) {
  const content = createElement("div", "space-y-5");
  for (const [group, keys] of glossaryGroups) {
    const section = createElement("section", "space-y-3");
    const list = createElement("dl", "space-y-3");
    for (const key of keys) {
      const { title, badge, summary } = terms[key];
      const term = createElement(
        "dt",
        "flex flex-wrap items-center gap-1.5 font-semibold text-ink",
        title,
      );
      term.append(
        createElement(
          "span",
          "rounded-pill bg-panel px-1.5 py-0.5 text-xs font-medium text-ink-muted",
          badge,
        ),
      );
      const row = createElement("div", "space-y-0.5");
      row.append(term, createElement("dd", "text-sm text-ink-muted", summary));
      list.append(row);
    }
    section.append(
      createElement(
        "h3",
        "border-b border-line pb-1 text-sm leading-snug font-bold",
        rules.glossaryGroups[group],
      ),
      list,
    );
    content.append(section);
  }
  return content;
}

/** Renders an accessible tabbed Texas Hold'em guide dialog for beginners. */
export function renderRulesGuide(
  labels: HoldemLabels,
  onClose: () => void,
  signal: AbortSignal,
): HTMLElement {
  const { rules } = labels;
  const dialog = createElement(
    "section",
    "holdem-rules-dialog flex max-h-[min(82dvh,36rem)] w-[min(100%,34rem)] flex-col overflow-hidden rounded-lg border border-line-strong bg-elevated text-left text-sm leading-normal text-ink shadow-modal",
    "",
    "rules-dialog",
  );
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");

  const header = createElement(
    "header",
    "flex items-center justify-between gap-2 border-b border-line px-4 py-3",
  );
  const title = createElement(
    "h2",
    "text-h3 leading-[1.32] font-semibold tracking-[-0.02em] text-balance break-keep",
    rules.title,
  );
  title.id = "holdem-rules-title";
  dialog.setAttribute("aria-labelledby", title.id);
  const close = createElement(
    "button",
    `${holdemButtons.secondary} shrink-0 px-3 text-sm`,
    rules.close,
    "rules-close",
  );
  close.type = "button";
  close.addEventListener("click", () => onClose(), { signal });
  header.append(title, close);

  const bar = createElement("div", "flex gap-1 border-b border-line bg-panel px-3 py-2");
  bar.setAttribute("role", "tablist");
  bar.setAttribute("aria-label", rules.title);
  const panel = createElement("div", "flex-1 overflow-y-auto p-4");
  panel.id = "holdem-rules-panel";
  panel.setAttribute("role", "tabpanel");
  panel.tabIndex = 0;

  const renderers = {
    flow: renderFlow,
    hands: renderHands,
    actions: renderActions,
    glossary: renderGlossary,
  };
  const keys = ["flow", "hands", "actions", "glossary"] as const;
  const tabs = keys.map((key, index) => {
    const tab = createElement("button", "", rules.tabs[key], `rules-tab-${key}`);
    tab.type = "button";
    tab.id = `holdem-rules-tab-${key}`;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panel.id);
    tab.addEventListener("click", () => select(index), { signal });
    tab.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
          return;
        }
        event.preventDefault();
        const offset = event.key === "ArrowRight" ? 1 : -1;
        const next = (index + offset + keys.length) % keys.length;
        select(next);
        tabs[next]?.focus();
      },
      { signal },
    );
    return tab;
  });

  /** Keep the shared panel and keyboard tab stop on the selected guide topic. */
  function select(activeIndex: number) {
    for (const [index, tab] of tabs.entries()) {
      const active = index === activeIndex;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      const colors = active ? "bg-ink text-canvas" : "text-ink-muted hover:text-ink";
      tab.className = `min-h-[44px] flex-1 rounded-sm px-1.5 text-xs font-semibold sm:px-2.5 sm:text-sm ${colors}`;
      const key = keys[index];
      if (active && key) {
        panel.setAttribute("aria-labelledby", tab.id);
        panel.replaceChildren(renderers[key](labels));
        panel.scrollTop = 0;
      }
    }
  }

  bar.append(...tabs);
  dialog.append(header, bar, panel);
  select(0);
  return dialog;
}
