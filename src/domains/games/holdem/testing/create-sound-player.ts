import { vi } from "vitest";

import type { HoldemSoundPlayer } from "../audio/holdem-sound-engine.ts";

/** Creates a silent player that tracks mute state and records every sound engine call. */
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
