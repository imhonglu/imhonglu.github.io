import type { P2pMessage } from "../types/p2p-protocol.ts";

/** Encodes a message for the string transport. */
export function serializeP2pMessage(message: P2pMessage): string {
  return JSON.stringify(message);
}
