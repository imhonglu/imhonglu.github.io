// cspell:words ABCDEFGHJKLMNPQRSTUVWXYZ
const ROOM_CODE_LENGTH = 6;
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * 혼동하기 쉬운 영문자와 숫자를 제외하고 6자리 방 코드를 생성합니다.
 *
 * @param rng - `[0, 1)` 범위의 난수를 반환하는 함수입니다. 생략하면 `Math.random`을 사용합니다.
 */
export function generateRoomCode(rng: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const index = Math.floor(rng() * alphabet.length);
    code += alphabet.charAt(Math.max(0, Math.min(index, alphabet.length - 1)));
  }

  return code;
}
