/** Narrows wire objects to records with unknown fields. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && Array.isArray(value) === false;
}

/** Requires a non-null object and rejects arrays. */
export function readObject(value: unknown) {
  if (isRecord(value)) {
    return value;
  }
  throw new TypeError("Expected an object.");
}
