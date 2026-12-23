import { ROOM_QUERY_PARAM } from "../constants/p2p.ts";
import { normalizeRoomCode } from "./normalize-room-code.ts";

/** Returns the normalized room code or `null` if the parameter is missing or invalid. */
export function parseRoomCodeFromSearch(search: string): string | null {
  const code = new URLSearchParams(search).get(ROOM_QUERY_PARAM);
  return code === null ? null : normalizeRoomCode(code);
}
