import type { P2pMessage } from "../types/p2p-protocol.ts";
import { readObject } from "./read-object.ts";

/**
 * 수신한 JSON 문자열이나 객체를 메시지로 디코딩합니다.
 *
 * @returns 검증한 메시지를 반환합니다. 입력 형식이 잘못되었거나 getter가 예외를 던지면 null을 반환합니다.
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
