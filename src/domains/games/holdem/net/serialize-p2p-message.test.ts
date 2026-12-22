import { describe, expect, it } from "vitest";

import { serializeP2pMessage } from "./serialize-p2p-message.ts";

describe("serializeP2pMessage", () => {
  it("preserves whitespace and escapes quotes and newlines in a client name", () => {
    const raw = serializeP2pMessage({ type: "hello", name: '  "Alice"\nSmith  ' });
    expect(raw).toBe('{"type":"hello","name":"  \\"Alice\\"\\nSmith  "}');
  });

  it("encodes the notice code and message in the host payload", () => {
    const raw = serializeP2pMessage({ type: "notice", code: "room-full", message: "Full" });
    expect(JSON.parse(raw)).toStrictEqual({ type: "notice", code: "room-full", message: "Full" });
  });
});
