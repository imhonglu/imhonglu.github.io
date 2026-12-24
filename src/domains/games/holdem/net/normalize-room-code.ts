/** 방 코드를 표준 형식으로 반환하고 입력이 유효하지 않으면 `null`을 반환합니다. */
export function normalizeRoomCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return /^[A-Z0-9]{4,16}$/.test(code) ? code : null;
}
