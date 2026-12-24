import type { P2pMessage } from "../types/p2p-protocol.ts";
import { readObject } from "./read-object.ts";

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
