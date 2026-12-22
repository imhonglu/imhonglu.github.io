import { describe, expect, it } from "vitest";

import { sanitizeDisplayName } from "./sanitize-display-name.ts";

describe("sanitizeDisplayName", () => {
  it("collapses whitespace before truncation and uses the supplied fallback", () => {
    expect(sanitizeDisplayName("  Alice \n\t Smith  ", "Guest")).toBe("Alice Smith");
    expect(sanitizeDisplayName("  \t  ", "Guest")).toBe("Guest");
    const longName = "1234567890123456789012345";
    expect(sanitizeDisplayName(longName, "Guest")).toBe("123456789012345678901234");
  });
});
