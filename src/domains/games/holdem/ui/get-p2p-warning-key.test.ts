import { describe, expect, it } from "vitest";

import { getP2pWarningKey } from "./get-p2p-warning-key.ts";

describe("getP2pWarningKey", () => {
  it.each([
    ["peer-connect-failed", "peerConnectWarning"],
    ["relay-failed", "relayWarning"],
    ["send-failed", "sendWarning"],
  ])("maps %s to %s", (code, key) => {
    expect(getP2pWarningKey(code)).toBe(key);
  });

  it.each(["unknown", undefined, null, 42, { code: "relay-failed" }])(
    "falls back to connectFailed for %j",
    (code) => {
      expect(getP2pWarningKey(code)).toBe("connectFailed");
    },
  );
});
