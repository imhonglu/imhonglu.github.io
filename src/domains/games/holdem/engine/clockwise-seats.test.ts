import { describe, expect, it } from "vitest";

import { clockwiseSeats } from "./clockwise-seats.ts";
import { createMatch } from "./create-match.ts";

describe("clockwiseSeats", () => {
  const { seats } = createMatch([
    { id: "A", name: "A", kind: "human" },
    { id: "B", name: "B", kind: "human" },
    { id: "C", name: "C", kind: "human" },
  ]);

  it.each([
    [-1, ["A", "B", "C"]],
    [0, ["B", "C", "A"]],
    [1, ["C", "A", "B"]],
    [2, ["A", "B", "C"]],
  ])("starts after index %i", (index, expected) => {
    expect(clockwiseSeats(seats, index).map((seat) => seat.id)).toEqual(expected);
  });

  it("returns an empty list for an empty table", () => {
    expect(clockwiseSeats([], -1)).toEqual([]);
  });
});
