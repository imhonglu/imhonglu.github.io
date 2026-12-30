// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import type { ActionLogEntry } from "../types/game.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";
import { renderActionHistory } from "./render-action-history.ts";

const labels = getHoldemLabels("en");
const entry: ActionLogEntry = {
  street: "flop",
  actorId: "A",
  actorName: "Alice",
  action: { type: "call" },
  chipsDelta: 20,
};

describe("renderActionHistory", () => {
  it("replaces previous entries with the localized empty message", () => {
    const list = document.createElement("ol");
    renderActionHistory(list, { log: [entry] }, labels, true);
    renderActionHistory(list, { log: [] }, getHoldemLabels("ko"), false);

    expect(list.childElementCount).toBe(1);
    expect(list.querySelector("li.holdem-empty-log")?.textContent).toBe("아직 기록이 없습니다.");
  });

  it("keeps the newest twelve actions in reverse order with street tooltip metadata", () => {
    const list = document.createElement("ol");
    const log = Array.from({ length: 13 }, (_, index) => ({ ...entry, chipsDelta: index + 1 }));
    renderActionHistory(list, { log }, labels, false);

    expect(list.childElementCount).toBe(12);
    expect(list.firstElementChild?.textContent).toBe("FlopAliceCall 13");
    expect(list.lastElementChild?.textContent).toBe("FlopAliceCall 2");
    const street = list.querySelector<HTMLElement>(".holdem-log-street");
    expect(street?.classList).toContain("inline-flex");
    expect(street?.classList).toContain("rounded-sm");
    expect(street?.classList).toContain("bg-panel");
    expect(street?.classList).toContain("text-xs");
    expect(street?.dataset).toMatchObject({
      term: "street:flop",
      focusKey: "history:0",
      termMode: "hover",
    });
  });

  it.each([
    { action: { type: "all-in" }, styles: ["font-bold", "text-danger"] },
    { action: { type: "bet", amount: 20 }, styles: ["font-bold", "text-ink"] },
    { action: { type: "raise", amount: 40 }, styles: ["font-bold", "text-ink"] },
    { action: { type: "call" }, styles: ["font-medium", "text-ink"] },
    { action: { type: "check" }, styles: ["font-medium", "text-ink"] },
    { action: { type: "fold" }, styles: ["font-normal", "text-ink-muted"] },
  ] satisfies { action: ActionLogEntry["action"]; styles: string[] }[])(
    "styles the $action.type decision",
    ({ action, styles }) => {
      const list = document.createElement("ol");
      renderActionHistory(list, { log: [{ ...entry, action }] }, labels, false);

      const decision = list.querySelector(".holdem-decision");
      expect(Array.from(decision?.classList ?? [])).toEqual(
        expect.arrayContaining(["tabular-nums", ...styles]),
      );
    },
  );

  it("emphasizes the viewer's actions by seat even when another player acts last", () => {
    const list = document.createElement("ol");
    const log = [entry, { ...entry, actorId: "B" }];
    renderActionHistory(list, { log, viewerSeatId: "A" }, labels, true);

    expect(list.querySelectorAll(".holdem-entry--viewer")).toHaveLength(1);
    const name = list.querySelector(".holdem-entry--viewer:last-child .holdem-name");
    expect(name?.classList).toContain("font-semibold");
    expect(name?.classList).toContain("text-ink");
    expect(list.firstElementChild?.querySelector(".holdem-name")?.classList).toContain("text-ink");

    renderActionHistory(list, { log }, labels, false);
    expect(list.querySelector(".holdem-entry--viewer")).toBeNull();
  });

  it("animates only the newest action and removes the animation on restoration", () => {
    const list = document.createElement("ol");
    const view = { log: [entry, { ...entry, chipsDelta: 40 }] };
    renderActionHistory(list, view, labels, true);

    expect(list.querySelectorAll(".holdem-entry--latest")).toHaveLength(1);
    expect(list.firstElementChild?.classList.contains("holdem-entry--latest")).toBe(true);
    expect(list.firstElementChild?.className).toContain("motion-safe:animate-[holdem-entry-in");
    const latest = list.firstElementChild?.classList;
    expect(latest).toContain("before:bg-caution");
    expect(latest).toContain("before:rounded-full");
    expect(latest).toContain("bg-panel/80");
    expect(latest).not.toContain("border-caution");
    expect(latest).not.toContain("border-s-2");
    expect(latest).not.toContain("rounded-sm");
    for (const row of list.children) {
      expect(row.classList).toContain("ps-2.5");
      expect(row.classList).toContain("pe-1.5");
    }
    const [latestStreet, previousStreet] = list.querySelectorAll(".holdem-log-street");
    expect(latestStreet?.classList).toContain("bg-elevated");
    expect(latestStreet?.classList).toContain("border-line/80");
    expect(previousStreet?.classList).toContain("bg-panel");
    expect(list.lastElementChild?.querySelector(".holdem-name")?.classList).toContain(
      "text-ink-muted",
    );

    renderActionHistory(list, view, labels, false);

    expect(list.querySelector(".holdem-entry--latest")).toBeNull();
    expect(list.querySelector('[class*="holdem-entry-in"]')).toBeNull();
  });
});
