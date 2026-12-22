import { ROOM_QUERY_PARAM } from "../constants/p2p.ts";
import { normalizeRoomCode } from "./normalize-room-code.ts";

/**
 * Builds a shareable room URL without the local fragment.
 *
 * @throws `RangeError` synchronously if the room code is invalid.
 * @throws `TypeError` synchronously if the code is valid but the base URL is not an absolute URL.
 */
export function buildRoomInviteUrl(baseUrl: string, roomCode: string): string {
  const code = normalizeRoomCode(roomCode);
  if (code === null) {
    throw new RangeError("Invalid room code.");
  }

  const url = new URL(baseUrl);
  url.searchParams.set(ROOM_QUERY_PARAM, code);
  url.hash = "";
  return url.toString();
}
