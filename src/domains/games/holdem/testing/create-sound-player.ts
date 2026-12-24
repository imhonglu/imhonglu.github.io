import { vi } from "vitest";

import type { HoldemSoundPlayer } from "../audio/holdem-sound-engine.ts";

/** 소리를 내지 않고 음소거 상태를 추적하며 사운드 엔진 호출을 모두 기록하는 플레이어를 생성합니다. */
export function createSoundPlayer(options?: { readonly initialMuted?: boolean }) {
  let muted = options?.initialMuted ?? false;

  return {
    isMuted: vi.fn<HoldemSoundPlayer["isMuted"]>(() => muted),
    setMuted: vi.fn<HoldemSoundPlayer["setMuted"]>((value) => {
      muted = value;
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
