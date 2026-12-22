import { describe, expect, it } from "vitest";

import { createDeck } from "./create-deck.ts";
import { shuffleDeck } from "./shuffle-deck.ts";

describe("shuffleDeck", () => {
  it.each([-0.1, 1, Number.NaN])("rejects an invalid random draw of %s", (draw) => {
    expect(() => shuffleDeck(createDeck(), () => draw)).toThrow(RangeError);
  });

  it("shuffles a copy without changing the original order or losing cards", () => {
    const deck = createDeck();
    const original = deck.map((card) => ({ ...card }));

    const shuffled = shuffleDeck(deck, () => 0.5);

    expect(deck).toEqual(original);
    expect(shuffled).not.toBe(deck);
    expect(shuffled).not.toEqual(original);
    expect(shuffled).toHaveLength(52);
    expect(shuffled).toEqual(expect.arrayContaining(original));
  });

  it("produces the same permutation for a fixed random source", () => {
    const deck = createDeck().slice(0, 4);
    const rng = () => 0;

    const shuffled = shuffleDeck(deck, rng);

    expect(shuffled).toEqual([deck[1], deck[2], deck[3], deck[0]]);
    expect(shuffleDeck(deck, rng)).toEqual(shuffled);
  });
});
