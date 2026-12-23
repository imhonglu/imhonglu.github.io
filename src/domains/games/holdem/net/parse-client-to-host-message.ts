import type { ClientToHostMessage } from "../types/p2p-protocol.ts";
import { sanitizeDisplayName } from "./sanitize-display-name.ts";
import { parseWireMessage, readAction, readInteger, readString } from "./wire-readers.ts";

/** Decodes only the validated fields of a client request or returns null for invalid input. */
export function parseClientToHostMessage(raw: unknown): ClientToHostMessage | null {
  return parseWireMessage<ClientToHostMessage>(raw, (message) => {
    const { type } = message;
    switch (type) {
      case "hello":
        return { type, name: sanitizeDisplayName(readString(message.name), "Player") };
      case "action":
        return {
          type,
          handNumber: readInteger(message.handNumber, 1),
          action: readAction(message.action),
        };
      default:
        return null;
    }
  });
}
