import { describe, expect, it } from "vitest";

import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import { getSeatLastActions } from "./get-seat-last-actions.ts";

const match = createMatch(
  [
    { id: "A", name: "Alice", kind: "human" },
    { id: "B", name: "Bob", kind: "human" },
  ],
  undefined,
  () => 0.5,
);
const calledState = applyAction(match, { type: "call" });

describe("getSeatLastActions", () => {
  it("returns only current street actions until settlement", () => {
    const flopState = applyAction(calledState, { type: "check" });
    const folded = projectTableView(applyAction(match, { type: "fold" }), "B");
    const checked = projectTableView(applyAction(flopState, { type: "check" }), "B");

    expect(getSeatLastActions(checked)).toEqual(new Map([["B", checked.log.at(-1)]]));
    expect(getSeatLastActions(folded)).toEqual(new Map());
  });

  it("keeps only the latest action per seat after a re-raise", () => {
    const raised = applyAction(calledState, { type: "raise", amount: 40 });
    const view = projectTableView(applyAction(raised, { type: "raise", amount: 60 }), "B");

    expect(getSeatLastActions(view)).toEqual(
      new Map([
        ["A", view.log.at(-1)],
        ["B", view.log.at(-2)],
      ]),
    );
  });

  it("returns undefined for prototype names when neither seat has acted", () => {
    const initial = createMatch(
      ["toString", "constructor"].map((id) => ({ id, name: id, kind: "human" })),
      undefined,
      () => 0.5,
    );
    const actions = getSeatLastActions(projectTableView(initial, "toString"));

    expect(actions.get("toString")).toBeUndefined();
    expect(actions.get("constructor")).toBeUndefined();
  });
});
