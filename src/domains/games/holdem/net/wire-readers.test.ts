import { describe, expect, it } from "vitest";

import { parseClientToHostMessage } from "./parse-client-to-host-message.ts";
import { parseHostToClientMessage } from "./parse-host-to-client-message.ts";
import {
  parseWireMessage,
  readAction,
  readInteger,
  readObject,
  readString,
} from "./wire-readers.ts";

describe("wire readers", () => {
  it("rejects a throwing getter at the message boundary without retrying it", () => {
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

  it("rejects arrays and null where a record is required", () => {
    expect(() => readObject([])).toThrow(TypeError);
    expect(() => readObject(null)).toThrow(TypeError);
  });

  it("accepts both integer bounds and rejects values just outside them", () => {
    expect(readInteger(2, 2, 6)).toBe(2);
    expect(readInteger(6, 2, 6)).toBe(6);
    expect(() => readInteger(1, 2, 6)).toThrow(RangeError);
    expect(() => readInteger(7, 2, 6)).toThrow(RangeError);
  });

  it("does not read or copy an amount for actions without a target", () => {
    let reads = 0;
    const action = {
      type: "call",
      get amount() {
        reads++;
        return 100;
      },
    };

    expect(readAction(action)).toStrictEqual({ type: "call" });
    expect(reads).toBe(0);
  });
});

describe("message boundaries", () => {
  it("rejects broken JSON, primitives, arrays and unknown types in either direction", () => {
    const inputs = ["{", "null", "[]", '"hello"', [], null, undefined, 1, true, { type: "x" }];
    for (const raw of inputs) {
      expect(parseClientToHostMessage(raw)).toBeNull();
      expect(parseHostToClientMessage(raw)).toBeNull();
    }
  });

  it("rejects messages sent in the wrong direction", () => {
    expect(parseHostToClientMessage({ type: "hello", name: "Alice" })).toBeNull();
    expect(
      parseClientToHostMessage({ type: "notice", code: "room-full", message: "Full" }),
    ).toBeNull();
  });
});
