import { describe, expect, it } from "vitest";

import { readObject, readOwn } from "./read-object.ts";

describe("readObject", () => {
  it("accepts a null prototype", () => {
    const value = Object.setPrototypeOf({ name: "Alice" }, null);
    expect(readObject(value)).toBe(value);
  });

  it("rejects class instances and custom prototypes", () => {
    class Message {
      type = "hello";
    }

    expect(() => readObject(new Message(), "Invalid message")).toThrow(
      new TypeError("Invalid message"),
    );
    expect(() => readObject(Object.setPrototypeOf({}, {}))).toThrow(TypeError);
  });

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

describe("readOwn", () => {
  it("ignores inherited fields on a plain object", () => {
    expect(readOwn({}, "toString")).toBeUndefined();
  });
});
