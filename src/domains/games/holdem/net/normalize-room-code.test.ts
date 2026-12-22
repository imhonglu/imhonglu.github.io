import { describe, expect, it } from "vitest";

import { normalizeRoomCode } from "./normalize-room-code.ts";

describe("normalizeRoomCode", () => {
  it("trims and converts codes to uppercase including both length limits", () => {
    expect(normalizeRoomCode("  i1o0\n")).toBe("I1O0");
    expect(normalizeRoomCode("1234567890123456")).toBe("1234567890123456");
  });

  it.each(["", "abc", "12345678901234567", "play-2", "play 2"])("rejects %j", (raw) => {
    expect(normalizeRoomCode(raw)).toBeNull();
  });
});
