import { describe, expect, it } from "vitest";

import { generateRoomCode } from "./generate-room-code.ts";

describe("generateRoomCode", () => {
  it("uses six unambiguous characters for every draw across the alphabet", () => {
    expect(generateRoomCode()).toHaveLength(6);
    for (let index = 0; index < 32; index++) {
      expect(generateRoomCode(() => index / 32)).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    }
  });

  it("uses the supplied draws in order and clamps both ends", () => {
    const draws = [-1, 0.25, 0.5, 0.75, 0.99, 1];
    expect(generateRoomCode(() => draws.shift() ?? 0)).toBe("AJS299");
  });
});
