// @vitest-environment happy-dom
// cspell:words labelledby
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { getHoldemLabels } from "./get-holdem-labels.ts";
import { renderRulesGuide } from "./render-rules-guide.ts";

/** 테스트가 끝나면 가이드의 이벤트 리스너를 모두 해제합니다. */
function guide(locale = "en") {
  const labels = getHoldemLabels(locale);
  const controller = new AbortController();
  onTestFinished(() => controller.abort());

  const onClose = vi.fn<() => void>();
  const dialog = renderRulesGuide(labels, onClose, controller.signal);

  function button(name: string) {
    const node = dialog.querySelector<HTMLButtonElement>(`[data-testid="holdem-rules-${name}"]`);
    expect.assert(node);

    return node;
  }

  return { dialog, labels, controller, onClose, button };
}

function texts(root: Element, selector: string) {
  return Array.from(root.querySelectorAll(selector), (node) => node.textContent);
}

describe("renderRulesGuide", () => {
  it("labels the modal and releases close and tab handlers on abort", () => {
    const { dialog, labels, controller, onClose, button } = guide();
    expect(
      dialog.matches(
        'section.holdem-rules-dialog[data-testid="holdem-rules-dialog"][role="dialog"][aria-modal="true"]',
      ),
    ).toBe(true);
    const title = dialog.querySelector("h2");
    expect.assert(title);
    expect(dialog.getAttribute("aria-labelledby")).toBe(title.id);
    expect(title.textContent).toBe(labels.rules.title);
    expect(title.classList).toContain("text-xl");
    expect(title.classList).toContain("leading-[1.32]");
    const close = button("close");
    expect(close.classList).toContain("size-11");
    expect(close.type).toBe("button");
    expect(close.getAttribute("aria-label")).toBe(labels.rules.close);
    expect(close.title).toBe(labels.rules.close);
    expect(close.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    close.click();
    expect(onClose).toHaveBeenCalledTimes(1);
    controller.abort();
    close.click();
    button("tab-hands").click();
    button("tab-flow").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(button("tab-flow").getAttribute("aria-selected")).toBe("true");
  });

  it("keeps the mobile header compact and the panel focus ring inside the dialog", () => {
    const { dialog } = guide("ko");
    const header = dialog.querySelector("header");
    expect(header?.classList).toContain("max-sm:py-2");
    const panel = dialog.querySelector<HTMLElement>('[role="tabpanel"]');
    expect(panel?.tabIndex).toBe(0);
    expect(panel?.classList).toContain("focus-visible:-outline-offset-2");
  });

  it("keeps title, panel and tab IDs unique across two guides", () => {
    const ids = new Set<string>();

    for (const { dialog, button } of [guide(), guide()]) {
      const title = dialog.querySelector("h2");
      const panel = dialog.querySelector('[role="tabpanel"]');
      expect.assert(title);
      expect.assert(panel);
      expect(dialog.getAttribute("aria-labelledby")).toBe(title.id);
      expect(panel.getAttribute("aria-labelledby")).toBe(button("tab-flow").id);

      const tabs = dialog.querySelectorAll('[role="tab"]');
      for (const tab of tabs) {
        expect(tab.getAttribute("aria-controls")).toBe(panel.id);
      }

      for (const element of [title, panel, ...tabs]) {
        expect(element.id).not.toBe("");
        expect(ids.has(element.id)).toBe(false);
        ids.add(element.id);
      }
    }
  });

  it("opens on four steps and keeps the panel linked to the clicked tab", () => {
    const { dialog, labels, button } = guide();
    const { rules } = labels;
    expect(dialog.querySelector('[role="tablist"]')?.getAttribute("aria-label")).toBe(rules.title);
    expect(texts(dialog, '[role="tab"]')).toEqual([
      rules.tabs.flow,
      rules.tabs.hands,
      rules.tabs.actions,
      rules.tabs.glossary,
    ]);
    expect(texts(dialog, "ol li span")).toEqual(["1", "2", "3", "4"]);
    expect(texts(dialog, "ol h3")).toEqual(rules.flowItems.map((item) => item.term));
    expect(texts(dialog, "ol p")).toEqual(rules.flowItems.map((item) => item.summary));
    const panel = dialog.querySelector('[role="tabpanel"]');
    expect.assert(panel);
    expect(button("tab-flow").getAttribute("aria-selected")).toBe("true");

    for (const key of ["hands", "actions", "glossary", "flow"]) {
      const current = button(`tab-${key}`);
      expect(current.classList).toContain("min-h-[44px]");
      expect(current.classList).toContain("leading-snug");
      expect(current.classList).toContain("break-keep");
      expect(current.classList).toContain("aria-selected:bg-ink");
      expect(current.classList).toContain("aria-selected:text-canvas");
      current.click();
      expect(current.getAttribute("aria-controls")).toBe(panel.id);
      expect(panel.getAttribute("aria-labelledby")).toBe(current.id);
      expect(
        dialog.querySelectorAll('[role="tab"][aria-selected="false"][tabindex="-1"]'),
      ).toHaveLength(3);
      expect(current.getAttribute("aria-selected")).toBe("true");
      expect(current.tabIndex).toBe(0);
    }
  });

  it("moves focus and selection together in both directions, including wraparound", () => {
    const { dialog, button } = guide();
    document.body.append(dialog);
    onTestFinished(() => dialog.remove());
    const flow = button("tab-flow");
    const hands = button("tab-hands");
    const actions = button("tab-actions");
    const glossary = button("tab-glossary");
    flow.focus();

    function move(from: HTMLButtonElement, key: string, to: HTMLButtonElement) {
      from.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      expect(document.activeElement).toBe(to);
      expect(from.getAttribute("aria-selected")).toBe("false");
      expect(to.getAttribute("aria-selected")).toBe("true");
    }

    move(flow, "ArrowRight", hands);
    move(hands, "ArrowLeft", flow);
    move(flow, "ArrowLeft", glossary);
    move(glossary, "ArrowLeft", actions);
    move(actions, "ArrowRight", glossary);
    move(glossary, "ArrowRight", flow);
  });

  it.each(["ko", "en"])(
    "shows all ten ranked hands and distinguishes core cards and suits in %s",
    (locale) => {
      const { dialog, labels, button } = guide(locale);
      button("tab-hands").click();
      const rows = dialog.querySelectorAll("ol > li");
      expect(rows).toHaveLength(10);
      const expected = [
        ["royal-flush", "A♠ K♠ Q♠ J♠ T♠", ""],
        ["straight-flush", "9♥ 8♥ 7♥ 6♥ 5♥", ""],
        ["four-of-a-kind", "Q♠ Q♥ Q♦ Q♣", "7♠"],
        ["full-house", "K♠ K♥ K♦ 9♣ 9♠", ""],
        ["flush", "A♥ J♥ 8♥ 5♥ 2♥", ""],
        ["straight", "T♠ 9♦ 8♣ 7♥ 6♠", ""],
        ["three-of-a-kind", "J♠ J♥ J♦", "A♣ 4♠"],
        ["two-pair", "K♠ K♦ 9♥ 9♣", "A♠"],
        ["one-pair", "A♠ A♥", "K♦ 8♣ 3♠"],
        ["high-card", "", "A♠ K♦ J♣ 7♥ 2♠"],
      ] as const;

      for (const [index, [category, core, kickers]] of expected.entries()) {
        const row = rows.item(index);
        expect(row.firstElementChild?.textContent).toBe(`#${index + 1}`);
        expect(row.querySelector("h3")?.textContent).toBe(labels.categories[category]);
        expect(row.querySelector("p")?.textContent).toBe(labels.rules.handDescriptions[category]);
        const chips = row.querySelectorAll('[lang="en"]');
        expect(chips).toHaveLength(5);
        expect(texts(row, '[lang="en"]').join(" ")).toBe(`${core} ${kickers}`.trim());
        expect(texts(row, ".border-caution.bg-caution-surface").join(" ")).toBe(core);

        for (const style of ["dark:bg-canvas", "dark:ring-1", "dark:ring-caution/50"]) {
          expect(texts(row, `[class~="${style}"]`).join(" ")).toBe(core);
        }

        expect(texts(row, ".border-line.bg-canvas").join(" ")).toBe(kickers);

        for (const chip of chips) {
          const isRed = chip.textContent.endsWith("♥") || chip.textContent.endsWith("♦");
          expect(chip.classList.contains("text-danger")).toBe(isRed);
          expect(chip.classList.contains("text-ink")).toBe(!isRed);
        }
      }
    },
  );

  it.each(["ko", "en"])(
    "lists each of the 20 terms once with its localized group, badge and definition in %s",
    (locale) => {
      const { dialog, labels, button } = guide(locale);
      button("tab-glossary").click();
      const groups = dialog.querySelectorAll('[role="tabpanel"] section');
      const { streets, shapes, table } = labels.rules.glossaryGroups;
      expect(Array.from(groups, (group) => group.querySelector("h3")?.textContent)).toEqual([
        streets,
        shapes,
        table,
      ]);
      expect(Array.from(groups, (group) => group.querySelectorAll("dt").length)).toEqual([
        5, 5, 10,
      ]);
      const titles = new Set<string>();

      for (const [index, prefix] of ["street:", "shape:", "table:"].entries()) {
        const expected = Object.entries(labels.terms)
          .filter(([key]) => key.startsWith(prefix))
          .map(([, entry]) => entry);
        const actual = Array.from(groups.item(index).querySelectorAll("dt"), (term) => ({
          title: term.firstChild?.textContent,
          badge: term.querySelector("span.text-xs")?.textContent,
          summary: term.nextElementSibling?.textContent,
        }));

        expect(actual).toHaveLength(expected.length);
        expect(actual).toEqual(expect.arrayContaining(expected));

        for (const { title } of actual) {
          expect.assert(title);
          titles.add(title);
        }
      }

      expect(titles.size).toBe(20);
      expect(Array.from(titles).slice(-2)).toEqual([
        labels.terms["table:unseen"].title,
        labels.terms["table:remaining-suits"].title,
      ]);
    },
  );

  it.each(["ko", "en"])(
    "pairs six terms and nine shortcuts with their descriptions in %s",
    (locale) => {
      const { dialog, labels, button } = guide(locale);
      button("tab-actions").click();
      const { actionItems, shortcutItems } = labels.rules;
      expect(dialog.querySelectorAll("dt")).toHaveLength(6);
      expect(texts(dialog, "dt")).toEqual(actionItems.map((item) => item.term));
      expect(texts(dialog, "dd")).toEqual(actionItems.map((item) => item.summary));
      expect(dialog.querySelectorAll("kbd")).toHaveLength(9);
      expect(texts(dialog, "kbd")).toEqual(shortcutItems.map((item) => item.term));
      expect(texts(dialog, "kbd + span")).toEqual(shortcutItems.map((item) => item.summary));
    },
  );
});
