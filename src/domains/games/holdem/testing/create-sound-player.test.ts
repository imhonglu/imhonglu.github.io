import { describe, expect, it } from "vitest";

import { createSoundPlayer } from "./create-sound-player.ts";

describe("createSoundPlayer", () => {
  it("starts unmuted unless isInitiallyMuted is set", () => {
    expect(createSoundPlayer().isMuted()).toBe(false);
    expect(createSoundPlayer({ isInitiallyMuted: true }).isMuted()).toBe(true);
  });

  it("tracks mute changes independently for each player", () => {
    const player = createSoundPlayer();
    const other = createSoundPlayer();

    player.setMuted(true);
    expect(player.isMuted()).toBe(true);
    expect(other.isMuted()).toBe(false);

    player.setMuted(false);
    expect(player.isMuted()).toBe(false);
    expect(player.setMuted.mock.calls).toEqual([[true], [false]]);
    expect(player.isMuted).toHaveBeenCalledTimes(2);
  });

  it("records playback arguments and cleanup calls", () => {
    const player = createSoundPlayer();

    player.playDeal(3, 80, 120);
    player.cancelPending();
    player.dispose();

    expect(player.playDeal).toHaveBeenCalledWith(3, 80, 120);
    expect(player.cancelPending).toHaveBeenCalledOnce();
    expect(player.dispose).toHaveBeenCalledOnce();
  });
});
