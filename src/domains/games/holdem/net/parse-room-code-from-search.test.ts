import { describe, expect, it } from "vitest";

import { parseRoomCodeFromSearch } from "./parse-room-code-from-search.ts";

describe("parseRoomCodeFromSearch", () => {
  it("decodes whitespace and normalizes the room parameter", () => {
    expect(parseRoomCodeFromSearch("?mode=play&room=+play23%20")).toBe("PLAY23");
  });

  it.each(["", "?other=play", "?room=", "?room=123", "?room=bad%23"])("rejects %j", (search) => {
    expect(parseRoomCodeFromSearch(search)).toBeNull();
  });
});
