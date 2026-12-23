import { describe, expect, it } from "vitest";

import { readString } from "./read-string.ts";

describe("readString", () => {
  it.for(["", " player "])("preserves %j", (value) => {
    expect(readString(value)).toBe(value);
  });

  it.for([null, undefined, [], {}, 0, false])("rejects %j without coercion", (value) => {
    expect(() => readString(value)).toThrow(TypeError);
  });
});
