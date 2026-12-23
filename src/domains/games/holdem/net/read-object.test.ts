import { describe, expect, it } from "vitest";

import { readObject } from "./read-object.ts";

describe("readObject", () => {
  it("returns the original object without reading its fields", () => {
    const value = {
      get name() {
        throw new Error("Unexpected field access");
      },
    };

    expect(readObject(value)).toBe(value);
  });

  it.for([null, undefined, [], "{}", 0, false])("rejects %j", (value) => {
    expect(() => readObject(value)).toThrow(TypeError);
  });
});
