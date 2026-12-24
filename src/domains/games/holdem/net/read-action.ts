import type { PlayerAction } from "../types/game.ts";
import { readInteger } from "./read-integer.ts";
import { readObject } from "./read-object.ts";

/** 액션에 필요한 필드만 복사하고 베팅과 레이즈의 목표 금액을 검증합니다. */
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
