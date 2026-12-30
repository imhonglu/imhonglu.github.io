import { describe, expect, it } from "vitest";

import { readObject, readOwn, readRequiredOwn } from "./read-object.ts";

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

describe.each([
  { name: "readOwn", read: readOwn },
  { name: "readRequiredOwn", read: readRequiredOwn },
])("$name", ({ read }) => {
  it("reads an own getter once and returns its first value", () => {
    let reads = 0;
    const record = {
      get count() {
        reads++;
        return reads;
      },
    };

    expect(read(record, "count")).toBe(1);
    expect(reads).toBe(1);
  });

  it("propagates the exact error thrown by an own getter", () => {
    const error = new Error("Getter failed");
    const record = {
      get name() {
        throw error;
      },
    };
    let thrown: unknown;

    try {
      read(record, "name");
    } catch (cause) {
      thrown = cause;
    }

    expect(thrown).toBe(error);
  });
});

describe("readOwn", () => {
  it("ignores inherited fields on a plain object", () => {
    expect(readOwn({}, "toString")).toBeUndefined();
  });
});

describe("readRequiredOwn", () => {
  it("returns the value of an own field even when it is undefined", () => {
    expect(readRequiredOwn({ name: "Alice" }, "name")).toBe("Alice");
    expect(readRequiredOwn({ name: undefined }, "name")).toBeUndefined();
  });

  it.for(["missing", "toString"])("rejects a missing or inherited field: %s", (key) => {
    expect(() => readRequiredOwn({}, key)).toThrow(new TypeError("Expected an own property."));
  });

  it("rejects an inherited getter without calling it", () => {
    let reads = 0;
    const prototype = {
      get name() {
        reads++;
        return "Alice";
      },
    };
    const record = Object.setPrototypeOf({}, prototype);

    expect(() => readRequiredOwn(record, "name")).toThrow(TypeError);
    expect(reads).toBe(0);
  });
});
