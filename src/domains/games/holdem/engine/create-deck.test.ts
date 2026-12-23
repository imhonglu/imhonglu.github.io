import { describe, expect, it } from "vitest";

import { createDeck } from "./create-deck.ts";

describe("createDeck", () => {
  it("contains 52 unique rank and suit combinations", () => {
    const deck = createDeck();
    const identities = new Set(deck.map(({ rank, suit }) => `${rank}-${suit}`));

    expect(deck).toHaveLength(52);
    expect(identities.size).toBe(52);
  });
});
