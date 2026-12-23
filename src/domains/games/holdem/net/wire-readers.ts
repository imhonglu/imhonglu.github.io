import type { PlayerAction } from "../types/game.ts";
import type { P2pMessage } from "../types/p2p-protocol.ts";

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

/**
 * Decodes a JSON string or an incoming object at the wire boundary.
 *
 * @returns The validated message or null for malformed input or a throwing getter.
 */
export function parseWireMessage<T extends P2pMessage>(
  raw: unknown,
  decode: (message: Record<string, unknown>) => T | null,
): T | null {
  try {
    const value: unknown = typeof raw === "string" ? JSON.parse(raw) : raw;
    return decode(readObject(value));
  } catch {
    return null;
  }
}

/** Requires a string without coercing other wire values. */
export function readString(value: unknown) {
  if (typeof value === "string") {
    return value;
  }
  throw new TypeError("Expected a string.");
}

/** Requires an integer within the inclusive bounds, defaulting to nonnegative values. */
export function readInteger(value: unknown, min = 0, max = Infinity) {
  if (typeof value === "number" && Number.isInteger(value) && value >= min && value <= max) {
    return value;
  }
  throw new RangeError("Expected an integer in range.");
}

/** Copies only the fields required by the action and validates bet and raise targets. */
export function readAction(value: unknown): PlayerAction {
  const action = readObject(value);
  const { type } = action;
  switch (type) {
    case "fold":
    case "check":
    case "call":
    case "all-in":
      return { type };
    case "bet":
    case "raise":
      return { type, amount: readInteger(action.amount, 1) };
    default:
      throw new RangeError("Unknown action.");
  }
}
