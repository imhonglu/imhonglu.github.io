import { describe, expect, it } from "vitest";

import { parseWireMessage } from "./parse-wire-message.ts";
import { readString } from "./read-string.ts";

describe("parseWireMessage", () => {
  it.for(['{"name":"Alice"}', { name: "Alice" }])("decodes %j", (raw) => {
    const result = parseWireMessage(raw, (message) => ({
      type: "hello",
      name: readString(message.name),
    }));

    expect(result).toStrictEqual({ type: "hello", name: "Alice" });
  });

  it.for(["{", "null", "[]", '"hello"', [], null, undefined, 1, true])(
    "rejects %s before decoding",
    (raw) => {
      let decoded = false;
      const result = parseWireMessage(raw, () => {
        decoded = true;
        return { type: "hello", name: "Alice" };
      });

      expect(result).toBeNull();
      expect(decoded).toBe(false);
    },
  );

  it("returns null without retrying a throwing getter", () => {
    let reads = 0;
    const raw = {
      get name() {
        reads++;
        throw new Error("Unavailable name");
      },
    };

    const result = parseWireMessage(raw, (message) => ({
      type: "hello",
      name: readString(message.name),
    }));

    expect(result).toBeNull();
    expect(reads).toBe(1);
  });
});
