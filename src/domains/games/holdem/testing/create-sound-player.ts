import { vi } from "vitest";

import type { HoldemSoundPlayer } from "../audio/holdem-sound-engine.ts";

/**
 * 소리를 내지 않고 음소거 상태를 추적하며 사운드 엔진 호출을 모두 기록하는 플레이어를 생성합니다.
 *
 * @param options - `isInitiallyMuted`를 생략하면 음소거를 끈 상태로 시작합니다.
 */
export function createSoundPlayer(options?: { readonly isInitiallyMuted?: boolean }) {
  const state = { isMuted: options?.isInitiallyMuted ?? false };

  return {
    isMuted: vi.fn<HoldemSoundPlayer["isMuted"]>(() => state.isMuted),
    setMuted: vi.fn<HoldemSoundPlayer["setMuted"]>((isMuted) => {
      state.isMuted = isMuted;
    }),
    cancelPending: vi.fn<HoldemSoundPlayer["cancelPending"]>(),
    unlock: vi.fn<HoldemSoundPlayer["unlock"]>(),
    playShuffle: vi.fn<HoldemSoundPlayer["playShuffle"]>(),
    playDeal: vi.fn<HoldemSoundPlayer["playDeal"]>(),
    playCheck: vi.fn<HoldemSoundPlayer["playCheck"]>(),
    playFold: vi.fn<HoldemSoundPlayer["playFold"]>(),
    playChips: vi.fn<HoldemSoundPlayer["playChips"]>(),
    playTurnCue: vi.fn<HoldemSoundPlayer["playTurnCue"]>(),
    playShowdown: vi.fn<HoldemSoundPlayer["playShowdown"]>(),
    playUiClick: vi.fn<HoldemSoundPlayer["playUiClick"]>(),
    dispose: vi.fn<HoldemSoundPlayer["dispose"]>(),
  } satisfies HoldemSoundPlayer;
}
