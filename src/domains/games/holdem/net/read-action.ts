import type { PlayerAction } from "../types/game.ts";
import { readInteger } from "./read-integer.ts";
import { readObject } from "./read-object.ts";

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
