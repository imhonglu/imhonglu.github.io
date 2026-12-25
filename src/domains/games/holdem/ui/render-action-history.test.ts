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
    expect(list.querySelector("li.holdem-empty-log")?.textContent).toBe("아직 액션이 없습니다.");
  });

  it("keeps the newest twelve actions in reverse order with street tooltip metadata", () => {
    const list = document.createElement("ol");
    const log = Array.from({ length: 13 }, (_, index) => ({ ...entry, chipsDelta: index + 1 }));
    renderActionHistory(list, { log }, labels, false);

    expect(list.childElementCount).toBe(12);
    expect(list.firstElementChild?.textContent).toBe("FlopAliceCall 13");
    expect(list.lastElementChild?.textContent).toBe("FlopAliceCall 2");
    expect(list.querySelector<HTMLElement>(".holdem-log-street")?.dataset).toMatchObject({
      term: "street:flop",
      focusKey: "history:0",
      termMode: "hover",
    });
  });

  it("animates only the newest action and removes the animation on restoration", () => {
    const list = document.createElement("ol");
    const view = { log: [entry, { ...entry, chipsDelta: 40 }] };
    renderActionHistory(list, view, labels, true);

    expect(list.querySelectorAll(".holdem-entry--latest")).toHaveLength(1);
    expect(list.firstElementChild?.classList.contains("holdem-entry--latest")).toBe(true);
    expect(list.firstElementChild?.className).toContain("motion-safe:animate-[holdem-entry-in");
    expect(list.lastElementChild?.classList.contains("text-ink-muted")).toBe(true);

    renderActionHistory(list, view, labels, false);

    expect(list.querySelector(".holdem-entry--latest")).toBeNull();
    expect(list.querySelector('[class*="holdem-entry-in"]')).toBeNull();
  });
});
