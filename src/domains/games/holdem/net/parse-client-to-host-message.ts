import type { ClientToHostMessage } from "../types/p2p-protocol.ts";
import { parseWireMessage } from "./parse-wire-message.ts";
import { readAction } from "./read-action.ts";
import { readInteger } from "./read-integer.ts";
import { readOwn } from "./read-object.ts";
import { readString } from "./read-string.ts";
import { sanitizeDisplayName } from "./sanitize-display-name.ts";

/** 클라이언트 요청에서 검증한 필드만 디코딩하고 입력이 잘못되면 `null`을 반환합니다. */
export function parseClientToHostMessage(raw: unknown): ClientToHostMessage | null {
  return parseWireMessage<ClientToHostMessage>(raw, (message) => {
    const type = readOwn(message, "type");

    switch (type) {
      case "hello":
        return { type, name: sanitizeDisplayName(readString(readOwn(message, "name")), "Player") };
      case "action":
        return {
          type,
          handNumber: readInteger(readOwn(message, "handNumber"), 1),
          actionSeq: readInteger(readOwn(message, "actionSeq"), 0),
          action: readAction(readOwn(message, "action")),
        };
      default:
        return null;
    }
  });
}
