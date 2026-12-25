import type { PlayerAction } from "../types/game.ts";
import { readInteger } from "./read-integer.ts";
import { readObject, readOwn } from "./read-object.ts";

/**
 * 액션에 필요한 필드만 복사하고 베팅과 레이즈의 목표 금액을 검증합니다.
 *
 * @throws `TypeError` 액션이 평면 객체가 아니면 동기적으로 던집니다.
 * @throws `RangeError` 알 수 없는 액션이거나 목표 금액이 양의 안전한 정수가 아니면 동기적으로 던집니다.
 * @throws 필드의 getter가 던진 예외를 동기적으로 전파합니다.
 */
export function readAction(value: unknown): PlayerAction {
  const action = readObject(value);
  const type = readOwn(action, "type");

  switch (type) {
    case "fold":
    case "check":
    case "call":
    case "all-in":
      return { type };
    case "bet":
    case "raise":
      return { type, amount: readInteger(readOwn(action, "amount"), 1) };
    default:
      throw new RangeError("Unknown action.");
  }
}
