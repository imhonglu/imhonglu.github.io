import type { P2pMessage } from "../types/p2p-protocol.ts";

/** 문자열로 전송할 수 있도록 메시지를 인코딩합니다. */
export function serializeP2pMessage(message: P2pMessage): string {
  return JSON.stringify(message);
}
