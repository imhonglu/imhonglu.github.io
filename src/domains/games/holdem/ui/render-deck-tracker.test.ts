// @vitest-environment happy-dom
// cspell:words preflop
import { describe, expect, it } from "vitest";

import { analyzeHandHint } from "../engine/analyze-hand-hint.ts";
import type { Card } from "../types/card.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";
import { renderDeckTracker } from "./render-deck-tracker.ts";

const en = getHoldemLabels("en");
const hole: Card[] = [
  { rank: 14, suit: "hearts" },
  { rank: 13, suit: "hearts" },
];
const flop: Card[] = [
  { rank: 12, suit: "hearts" },
  { rank: 11, suit: "diamonds" },
  { rank: 2, suit: "hearts" },
];

function texts(root: HTMLElement, selector: string) {
  return Array.from(root.querySelectorAll(selector), (node) => node.textContent);
}

/** 같은 용어를 설명하는 버튼도 포커스를 따로 복원할 수 있도록 두 키를 함께 확인합니다. */
function terms(root: HTMLElement, selector: string) {
  return Array.from(root.querySelectorAll(selector), (node) => {
    expect.assert(node instanceof HTMLButtonElement);
    expect(node.type).toBe("button");
    expect(node.dataset.termMode).toBeUndefined();
    expect(node.getAttribute("aria-expanded")).toBe("false");
    expect(node.classList).toContain("decoration-dotted");
    expect(node.classList).toContain("relative");
    expect(node.classList).toContain("max-sm:after:absolute");
    expect(node.classList).toContain("max-sm:after:-inset-y-2.5");
    expect(node.classList).toContain("max-sm:after:-inset-x-1");
    expect(node.classList).toContain("max-sm:after:min-h-[44px]");
    expect(node.classList).toContain("max-sm:after:min-w-[44px]");
    expect(node.classList).toContain("max-sm:after:content-['']");
    expect(node.classList).not.toContain("truncate");

    return [node.dataset.term, node.dataset.focusKey];
  });
}

/** 요약 버튼은 아웃 수와 확률을 나눠 보여 주고 접근 가능한 이름으로 함께 읽습니다. */
function expectTotal(tracker: HTMLElement, outs: string, percent: string) {
  const total = tracker.querySelector(".holdem-tracker-current > button.holdem-tracker-total");

  expect.assert(total instanceof HTMLButtonElement);
  expect(total.getAttribute("aria-label")).toBe(`${outs} · ${percent}`);
  expect(total.classList).toContain("inline-flex");
  expect(total.classList).toContain("items-baseline");
  expect(total.classList).toContain("gap-1.5");
  expect(texts(total, "span.holdem-tracker-outs-count.text-xs.font-medium.text-ink-muted")).toEqual(
    [outs],
  );
  expect(texts(total, "strong.holdem-tracker-prob.text-sm.font-bold.text-ink")).toEqual([percent]);
}

describe("renderDeckTracker", () => {
  it("reserves the draw area and four suit cells between hands", () => {
    const tracker = renderDeckTracker(null, en);

    expect(tracker.matches('section.holdem-tracker[data-testid="holdem-tracker"]')).toBe(true);
    expect(tracker.getAttribute("aria-label")).toBe("Deck Tracker");
    expect(
      texts(tracker, ".holdem-tracker-title.text-sm.leading-snug, .holdem-tracker-unseen"),
    ).toEqual(["Deck Tracker", ""]);
    expect(tracker.querySelector("span.holdem-tracker-unseen")).not.toBeNull();
    expect(
      texts(tracker, ".holdem-tracker-suits-header > span.holdem-tracker-suits-label"),
    ).toEqual(["Remaining by suit"]);
    expect(
      tracker.querySelector("button, [data-term], [data-focus-key], [aria-expanded]"),
    ).toBeNull();
    expect(texts(tracker, ".holdem-tracker-empty, .holdem-tracker-placeholder")).toEqual([
      "No active hand.",
      "No active hand.",
    ]);
    const draws = tracker.querySelector(".holdem-tracker-draws.overflow-y-auto");
    expect(draws?.classList).toContain("lg:h-46");
    expect(draws?.classList).toContain("pb-1");
    expect(draws?.classList).toContain("max-lg:h-auto");
    expect(draws?.classList).toContain("max-lg:max-h-56");
    expect(draws?.classList).not.toContain("h-44");
    expect(
      texts(
        tracker,
        ".holdem-tracker-deck > .holdem-tracker-suits-header + .holdem-tracker-suits > span",
      ),
    ).toEqual(["♠ -", "♥ -", "♦ -", "♣ -"]);
  });

  it.each([
    ["en", "Remaining by suit"],
    ["ko", "무늬별 남은 카드"],
  ])("핸드 중에는 무늬별 남은 카드 제목을 용어 버튼으로 표시한다 (%s)", (locale, label) => {
    const tracker = renderDeckTracker(analyzeHandHint(hole, flop), getHoldemLabels(locale));

    expect(terms(tracker, ".holdem-tracker-suits-label")).toEqual([
      ["table:remaining-suits", "tracker:remaining-suits"],
    ]);
    expect(texts(tracker, ".holdem-tracker-suits-label")).toEqual([label]);
  });

  it("shows ordered flop draws, distinct totals, two-color outs and all unseen cards", () => {
    const tracker = renderDeckTracker(analyzeHandHint(hole, flop), en);

    expect(terms(tracker, ".holdem-tracker-unseen")).toEqual([["table:unseen", "tracker:unseen"]]);
    expect(terms(tracker, ".holdem-tracker-hand")).toEqual([
      ["category:high-card", "tracker:hand"],
    ]);
    expect(terms(tracker, ".holdem-tracker-total")).toEqual([["table:outs", "tracker:total"]]);
    expect(terms(tracker, ".holdem-tracker-category")).toEqual([
      ["category:flush", "tracker:draw:flush"],
      ["category:straight", "tracker:draw:straight"],
      ["category:one-pair", "tracker:draw:one-pair"],
    ]);
    expect(terms(tracker, ".holdem-tracker-odds")).toEqual([
      ["table:outs", "tracker:odds:flush"],
      ["table:outs", "tracker:odds:straight"],
      ["table:outs", "tracker:odds:one-pair"],
    ]);
    expect(texts(tracker, ".holdem-tracker-unseen")).toEqual(["47 unseen"]);
    expectTotal(tracker, "18 outs", "62.4%");
    expect(tracker.querySelector(".text-caution, .bg-caution")).toBeNull();
    expect(texts(tracker, ".holdem-tracker-draws > ol > li .holdem-tracker-category")).toEqual([
      "Flush",
      "Straight",
      "One Pair",
    ]);
    expect(texts(tracker, ".holdem-tracker-odds")).toEqual([
      "9 outs · 35.0%",
      "3 outs · 12.5%",
      "6 outs · 24.1%",
    ]);
    expect(texts(tracker, ".holdem-tracker-odds.font-bold.text-ink")).toEqual(["9 outs · 35.0%"]);
    expect(texts(tracker, ".holdem-tracker-odds.text-ink-muted")).toEqual([
      "3 outs · 12.5%",
      "6 outs · 24.1%",
    ]);
    const list = tracker.querySelector(".holdem-tracker-list");
    expect(list?.classList).toContain("max-sm:px-1");
    expect(list?.classList).toContain("max-sm:pt-2.5");
    expect(texts(tracker, 'li:nth-child(2) .holdem-out-chip[lang="en"].text-ink')).toEqual([
      "T♠",
      "T♣",
    ]);
    expect(texts(tracker, "li:nth-child(2) .holdem-out-chip.text-danger")).toEqual(["T♦"]);
    expect(
      tracker.querySelector(".holdem-out-chip.text-xs.leading-none.text-danger")?.textContent,
    ).toBe("J♥");
    const chip = tracker.querySelector(".holdem-out-chip");
    expect(chip?.classList).toContain("border-line-strong/80");
    expect(chip?.classList).toContain("px-1.5");
    expect(chip?.classList).toContain("py-0.5");
    const tracks = tracker.querySelectorAll(".holdem-tracker-bar");
    expect(tracks).toHaveLength(3);
    for (const track of tracks) {
      expect(track.classList).toContain("h-1.5");
      expect(track.classList).toContain("bg-line/70");
    }
    const bars = tracker.querySelectorAll<HTMLElement>(
      '.holdem-tracker-bar[aria-hidden="true"] > span',
    );
    expect(Array.from(bars, (bar) => bar.style.width)).toEqual(["35%", "12%", "24%"]);
    expect(bars[0]?.classList.contains("bg-ink")).toBe(true);
    expect(bars[2]?.classList.contains("bg-ink-muted")).toBe(true);
    expect(texts(tracker, ".holdem-tracker-suits > .text-danger")).toEqual(["♥ 9", "♦ 12"]);
    const suits = texts(tracker, ".holdem-tracker-suits.grid-cols-4 > span.rounded-md.bg-panel");
    expect(suits).toEqual(["♠ 13", "♥ 9", "♦ 12", "♣ 13"]);
    expect(suits.reduce((sum, cell) => sum + Number(cell?.slice(2)), 0)).toBe(47);
  });

  it("턴에서는 전체 아웃 수와 리버까지의 확률을 용어 버튼에 표시한다", () => {
    const turn: Card[] = [...flop, { rank: 7, suit: "clubs" }];
    const tracker = renderDeckTracker(analyzeHandHint(hole, turn), en);

    expectTotal(tracker, "18 outs", "39.1%");
    expect(terms(tracker, ".holdem-tracker-total")).toEqual([["table:outs", "tracker:total"]]);
  });

  /** 미리보기 한도를 확인하기 위해 플롭의 아웃을 한 드로우에 모읍니다. */
  function renderPreview(count: number, labels = en) {
    const hint = analyzeHandHint(hole, flop);

    expect.assert(hint);

    const outs = hint.draws.flatMap((draw) => draw.outs).slice(0, count);

    return renderDeckTracker(
      { ...hint, draws: [{ category: "one-pair", outs, probability: 0.25 }] },
      labels,
    );
  }

  it.each([12, 15])("caps a preview of %i outs without reducing the count", (count) => {
    const tracker = renderPreview(count);

    expect(tracker.querySelectorAll(".holdem-out-chip")).toHaveLength(12);
    expect(texts(tracker, ".holdem-out-more:last-child")).toEqual(count === 12 ? [] : ["+3"]);
    expect(texts(tracker, ".holdem-tracker-odds.font-bold.text-ink")).toEqual([
      `${count} outs · 25.0%`,
    ]);
    expect(tracker.querySelector(".holdem-tracker-bar > .bg-ink")).not.toBeNull();
  });

  it.each([
    ["en", "Show all outs", "Show fewer outs"],
    ["ko", "전체 아웃 보기", "접기"],
  ])("expands and collapses 15 outs in the same draw in %s", (locale, showAll, showLess) => {
    const tracker = renderPreview(15, getHoldemLabels(locale));
    const preview = tracker.querySelector(".holdem-tracker-outs");
    const toggle = tracker.querySelector(".holdem-tracker-outs + .holdem-out-more");
    const initial = texts(tracker, ".holdem-out-chip");

    expect.assert(preview);
    expect.assert(toggle instanceof HTMLButtonElement);
    expect(toggle.classList).toContain("max-sm:mt-1");
    expect(toggle.classList).toContain("max-sm:min-h-[44px]");
    expect(toggle.classList).toContain("max-sm:min-w-[44px]");
    expect(toggle.type).toBe("button");
    expect(toggle.hasAttribute("data-term")).toBe(false);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-label")).toBe(showAll);
    expect(initial).toHaveLength(12);

    toggle.click();
    expect(preview.querySelectorAll(".holdem-out-chip")).toHaveLength(15);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.getAttribute("aria-label")).toBe(showLess);
    expect(toggle.textContent).toBe(showLess);
    expect(toggle.closest(".holdem-tracker-draws.overflow-y-auto")).not.toBeNull();

    toggle.click();
    expect(texts(tracker, ".holdem-out-chip")).toEqual(initial);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-label")).toBe(showAll);
    expect(toggle.textContent).toBe("+3");
  });

  it.each([
    ["ko", "덱 트래커", "미공개 50장", "수티드 커넥터 · A·K", "원 페어", "6 아웃"],
    ["en", "Deck Tracker", "50 unseen", "Suited Connector · A·K", "One Pair", "6 outs"],
  ])("uses the first preflop draw in %s", (locale, title, unseen, hand, category, outs) => {
    const hint = analyzeHandHint(hole, []);
    const tracker = renderDeckTracker(hint, getHoldemLabels(locale));

    expect(hint?.totalUniqueOuts).toBe(0);
    expect(tracker.getAttribute("aria-label")).toBe(title);
    expect(texts(tracker, ".holdem-tracker-title")).toEqual([title]);
    expectTotal(tracker, outs, "32.4%");
    expect(terms(tracker, ".holdem-tracker-hand")).toEqual([
      ["shape:suited-connector", "tracker:hand"],
    ]);
    expect(terms(tracker, ".holdem-tracker-total")).toEqual([["table:outs", "tracker:total"]]);
    expect(
      texts(
        tracker,
        ".holdem-tracker-unseen, .holdem-tracker-hand, .holdem-tracker-category, .holdem-tracker-odds",
      ),
    ).toEqual([unseen, hand, category, `${outs} · 32.4%`]);
  });

  it("prefers the pocket pair shape over the made pair category before the flop", () => {
    const hint = analyzeHandHint([hole[0], { rank: 14, suit: "clubs" }], []);
    const tracker = renderDeckTracker(hint, en);

    expect(terms(tracker, ".holdem-tracker-hand")).toEqual([["shape:pocket-pair", "tracker:hand"]]);
  });

  it("시작 패의 유형과 족보, 드로우가 없으면 미공개 카드 수와 무늬별 남은 카드만 버튼으로 표시한다", () => {
    const hint = analyzeHandHint(hole, []);

    expect.assert(hint);

    const tracker = renderDeckTracker(
      { ...hint, preflopShape: null, currentCategory: null, draws: [] },
      en,
    );

    expect(texts(tracker, "span.holdem-tracker-hand, span.holdem-tracker-total")).toEqual(["", ""]);
    expect(terms(tracker, "button, [data-term], [data-focus-key], [aria-expanded]")).toEqual([
      ["table:unseen", "tracker:unseen"],
      ["table:remaining-suits", "tracker:remaining-suits"],
    ]);
  });

  it.each([
    ["turn", "No higher draws"],
    ["river", "River complete"],
  ] as const)("keeps the empty list and summary consistent on the %s", (street, message) => {
    const board: Card[] = [
      { rank: 12, suit: "hearts" },
      { rank: 11, suit: "hearts" },
      { rank: 10, suit: "hearts" },
      { rank: 3, suit: "clubs" },
      { rank: 4, suit: "clubs" },
    ];
    const tracker = renderDeckTracker(
      analyzeHandHint(hole, board.slice(0, street === "turn" ? 4 : 5)),
      en,
    );

    expect(
      texts(
        tracker,
        ".holdem-tracker-total.font-semibold.text-ink-muted, .holdem-tracker-draws > .holdem-tracker-placeholder",
      ),
    ).toEqual([message, message]);
    expect(tracker.querySelector("span.holdem-tracker-total")).not.toBeNull();
    expect(terms(tracker, "button, [data-term], [data-focus-key], [aria-expanded]")).toEqual([
      ["table:unseen", "tracker:unseen"],
      ["category:royal-flush", "tracker:hand"],
      ["table:remaining-suits", "tracker:remaining-suits"],
    ]);
    expect(tracker.querySelector("ol")).toBeNull();
  });
});
