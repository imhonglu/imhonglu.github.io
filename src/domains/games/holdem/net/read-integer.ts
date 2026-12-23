/** Requires a safe integer within the inclusive bounds, defaulting to nonnegative values. */
export function readInteger(value: unknown, min = 0, max = Infinity) {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max) {
    return value;
  }
  throw new RangeError("Expected an integer in range.");
}
