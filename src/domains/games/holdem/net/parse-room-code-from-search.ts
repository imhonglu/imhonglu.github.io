import { ROOM_QUERY_PARAM } from "../constants/room-query-param.ts";
import { normalizeRoomCode } from "./normalize-room-code.ts";

/** 정규화한 방 코드를 반환하며 쿼리 매개변수가 없거나 값이 유효하지 않으면 `null`을 반환합니다. */
export function parseRoomCodeFromSearch(search: string): string | null {
  const code = new URLSearchParams(search).get(ROOM_QUERY_PARAM);
  return code === null ? null : normalizeRoomCode(code);
}
