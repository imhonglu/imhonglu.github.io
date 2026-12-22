import { describe, expect, it } from "vitest";

import { buildRoomInviteUrl } from "./build-room-invite-url.ts";

describe("buildRoomInviteUrl", () => {
  it("replaces the room, keeps other parameters and removes the fragment", () => {
    const base = "https://example.com/holdem?mode=play&room=old#seat";
    expect(buildRoomInviteUrl(base, " play23 ")).toBe(
      "https://example.com/holdem?mode=play&room=PLAY23",
    );
  });

  it("rejects invalid codes before building the URL", () => {
    expect(() => buildRoomInviteUrl("https://example.com/", "bad")).toThrow(RangeError);
    expect(() => buildRoomInviteUrl("/holdem", "bad")).toThrow(RangeError);
  });

  it("rejects a relative base URL for a valid code", () => {
    expect(() => buildRoomInviteUrl("/holdem", "PLAY23")).toThrow(TypeError);
  });
});
