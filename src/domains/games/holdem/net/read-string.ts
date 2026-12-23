/** Requires a string without coercing other wire values. */
export function readString(value: unknown) {
  if (typeof value === "string") {
    return value;
  }
  throw new TypeError("Expected a string.");
}
