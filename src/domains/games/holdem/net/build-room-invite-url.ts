import { ROOM_QUERY_PARAM } from "../constants/room-query-param.ts";
import { normalizeRoomCode } from "./normalize-room-code.ts";

/**
 * 기준 URL에서 프래그먼트를 제외하고 공유용 방 초대 URL을 만듭니다.
 *
 * @throws `RangeError` - 방 코드가 유효하지 않으면 동기적으로 던집니다.
 * @throws `TypeError` - 방 코드는 유효하지만 기준 URL이 절대 URL이 아니면 동기적으로 던집니다.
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
