// cspell:words labelledby
import { HOLDEM_HAND_EXAMPLES } from "../constants/holdem-hand-examples.ts";
import { HOLDEM_STREETS } from "../constants/holdem-streets.ts";
import { createDialogHeader } from "./create-dialog-header.ts";
import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";
import { holdemTypography } from "./holdem-typography.ts";
import { renderHandExampleChips } from "./render-hand-example-chips.ts";

const glossaryGroups = [
  ["streets", HOLDEM_STREETS.map((street) => `street:${street}` as const)],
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
      "table:remaining-suits",
    ],
  ],
] as const;

function renderFlow({ rules }: HoldemLabels) {
  const list = createElement("ol", "space-y-3");

  for (const [index, { term, summary }] of rules.flowItems.entries()) {
    const row = createElement("li", "flex gap-3 rounded-lg border border-line p-3");
    const copy = createElement("div", "space-y-1");

    copy.append(
      createElement("h3", "font-semibold text-ink break-keep", term),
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

/** 강한 족보부터 차례로 예시를 보여 주고 족보를 결정하는 카드를 강조합니다. */
function renderHands({ categories, rules }: HoldemLabels) {
  const list = createElement("ol", "divide-y divide-line");

  for (const [index, { category, cards, coreCount }] of HOLDEM_HAND_EXAMPLES.entries()) {
    const row = createElement("li", "flex gap-2 py-3 first:pt-0 last:pb-0");
    const copy = createElement("div", "space-y-2");

    copy.append(
      createElement("h3", "font-semibold text-ink break-keep", categories[category]),
      createElement("p", "text-xs text-ink-muted", rules.handDescriptions[category]),
      renderHandExampleChips({ cards, coreCount, chipPaddingClasses: "py-1" }),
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

/** 액션 이름과 용어집의 표제어에 붙일 설명입니다. */
interface RuleDefinition {
  readonly term: string;
  readonly summary: string;
  readonly badge?: string;
}

/** 용어집 항목에는 표제어 옆에 분류 배지를 함께 표시합니다. */
function renderDefinitions(items: readonly RuleDefinition[]) {
  const list = createElement("dl", "space-y-3");

  for (const { term, summary, badge } of items) {
    const entry = createElement("div", "space-y-1");
    const title = createElement("dt", "font-semibold text-ink", term);

    if (badge !== undefined) {
      title.classList.add("flex", "flex-wrap", "items-center", "gap-2");
      title.append(
        createElement(
          "span",
          `${holdemTypography.microLabel} rounded-full bg-panel px-1.5 py-0.5 text-ink-muted`,
          badge,
        ),
      );
    }

    entry.append(title, createElement("dd", "text-sm text-ink-muted", summary));
    list.append(entry);
  }

  return list;
}

/** 베팅할 때 선택할 수 있는 액션과 단축키를 안내합니다. */
function renderActions({ rules }: HoldemLabels) {
  const content = createElement("div", "space-y-4");
  const shortcuts = createElement(
    "ul",
    "grid grid-cols-2 gap-2 border-t border-line pt-4 max-sm:grid-cols-1",
  );

  for (const { term, summary } of rules.shortcutItems) {
    const row = createElement("li", "flex items-center gap-2");
    row.append(
      createElement(
        "kbd",
        "shrink-0 rounded-sm border border-line-strong bg-panel px-1.5 py-0.5 font-mono text-xs font-semibold text-ink",
        term,
      ),
      createElement("span", "text-xs text-ink-muted", summary),
    );
    shortcuts.append(row);
  }

  content.append(renderDefinitions(rules.actionItems), shortcuts);

  return content;
}

/** 홀덤 용어를 진행 단계, 시작 패, 테이블 용어로 나누어 설명합니다. */
function renderGlossary({ rules, terms }: HoldemLabels) {
  const content = createElement("div", "space-y-5");

  for (const [group, keys] of glossaryGroups) {
    const section = createElement("section", "space-y-3");
    const definitions = keys.map((key) => {
      const { title, badge, summary } = terms[key];

      return { term: title, badge, summary };
    });

    section.append(
      createElement(
        "h3",
        `${holdemTypography.panelTitle} border-b border-line pb-2 text-ink break-keep`,
        rules.glossaryGroups[group],
      ),
      renderDefinitions(definitions),
    );
    content.append(section);
  }

  return content;
}

let nextRulesGuideId = 0;

/** 처음 홀덤을 접하는 사람이 주제별로 규칙을 찾아볼 수 있는 대화 상자를 반환합니다. */
export function renderRulesGuide(
  labels: HoldemLabels,
  onClose: () => void,
  signal: AbortSignal,
): HTMLElement {
  const guideId = nextRulesGuideId++;
  const { rules } = labels;
  const dialog = createElement(
    "section",
    `holdem-rules-dialog ${holdemSurfaces.modalCard} flex max-h-[min(82dvh,36rem)] w-[min(100%,34rem)] flex-col overflow-hidden text-left text-sm leading-normal`,
    "",
    "rules-dialog",
  );
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");

  const header = createDialogHeader({
    titleId: `holdem-rules-title-${guideId}`,
    titleText: rules.title,
    className: "border-b border-line px-4 py-3 max-sm:py-2",
    closeLabel: rules.close,
    closeTestId: "rules-close",
    onClose,
    signal,
  });
  dialog.setAttribute("aria-labelledby", header.title.id);

  const bar = createElement(
    "div",
    "flex items-stretch gap-1 border-b border-line bg-panel px-3 py-2",
  );
  bar.setAttribute("role", "tablist");
  bar.setAttribute("aria-label", rules.title);
  const panel = createElement("div", "flex-1 overflow-y-auto p-4 focus-visible:-outline-offset-2");
  panel.id = `holdem-rules-panel-${guideId}`;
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
    const tab = createHoldemButton({
      className:
        "min-h-[44px] flex-1 rounded-md px-1.5 text-xs leading-snug font-semibold text-ink-muted break-keep aria-selected:bg-ink aria-selected:text-canvas aria-[selected=false]:hover:text-ink sm:px-2.5 sm:text-sm",
      label: rules.tabs[key],
      testId: `rules-tab-${key}`,
      onClick: () => select(index),
      signal,
    });
    tab.id = `holdem-rules-tab-${key}-${guideId}`;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panel.id);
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

  /** 선택한 주제의 내용만 표시하고 해당 탭만 키보드 탐색 순서에 포함합니다. */
  function select(activeIndex: number) {
    for (const [index, tab] of tabs.entries()) {
      const isActive = index === activeIndex;
      tab.setAttribute("aria-selected", String(isActive));
      tab.tabIndex = isActive ? 0 : -1;
      const key = keys[index];

      if (isActive && key) {
        panel.setAttribute("aria-labelledby", tab.id);
        panel.replaceChildren(renderers[key](labels));
        panel.scrollTop = 0;
      }
    }
  }

  bar.append(...tabs);
  dialog.append(header.element, bar, panel);
  select(0);

  return dialog;
}
