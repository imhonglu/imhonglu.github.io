// cspell:words ABCDEFGHJKLMNPQRSTUVWXYZ
const ROOM_CODE_LENGTH = 6;
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Generates a six-character room code without easily confused letters and digits.
 *
 * @param rng - Supplies draws in `[0, 1)` and defaults to `Math.random`.
 */
export function generateRoomCode(rng: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const index = Math.floor(rng() * alphabet.length);
    code += alphabet.charAt(Math.max(0, Math.min(index, alphabet.length - 1)));
  }

  return code;
}
