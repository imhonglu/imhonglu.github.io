// cspell:words holdem
import { describe, expect, it, onTestFinished, vi } from "vitest";

import {
  type ChipSoundIntensity,
  HoldemSoundEngine,
  type HoldemSoundPlayer,
} from "./holdem-sound-engine.ts";

function parameter() {
  return {
    value: 1,
    setValueAtTime: vi.fn<(value: number, time: number) => void>(),
    linearRampToValueAtTime: vi.fn<(value: number, time: number) => void>(),
    exponentialRampToValueAtTime: vi.fn<(value: number, time: number) => void>(),
  };
}

function source() {
  return {
    connect: vi.fn<(destination: unknown) => void>(),
    start: vi.fn<(time: number) => void>(),
    stop: vi.fn<(time: number) => void>(),
  };
}

/** Retains typed node instances in creation order for each factory. */
function recordNodes<T>(create: () => T) {
  const nodes: T[] = [];
  return {
    nodes,
    create: () => {
      const node = create();
      nodes.push(node);
      return node;
    },
  };
}

/** Records the Web Audio graph and the events scheduled on a nonzero clock. */
function createPlayer(initialMuted = false) {
  const oscillators = recordNodes(() => ({ ...source(), type: "sine", frequency: parameter() }));
  const noise = recordNodes(source);
  const filters = recordNodes(() => ({
    type: "",
    frequency: parameter(),
    Q: parameter(),
    connect: vi.fn<(destination: unknown) => void>(),
  }));
  const gains = recordNodes(() => ({
    gain: parameter(),
    connect: vi.fn<(destination: unknown) => void>(),
  }));
  const context = {
    currentTime: 2,
    sampleRate: 48000,
    state: "running",
    destination: {},
    createOscillator: vi.fn<typeof oscillators.create>(oscillators.create),
    createBufferSource: noise.create,
    createBiquadFilter: filters.create,
    createGain: vi.fn<typeof gains.create>(gains.create),
    createBuffer: vi.fn<
      (channels: number, length: number, rate: number) => { getChannelData: () => Float32Array }
    >((_channels, length) => ({
      getChannelData: () => new Float32Array(length),
    })),
    resume: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    close: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  };

  vi.stubGlobal("AudioContext", function FakeAudioContext() {
    return context;
  });
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const createAudioContext = vi.fn<() => AudioContext>(() => new AudioContext());
  const player = new HoldemSoundEngine({ initialMuted, createAudioContext, rng: () => 0.25 });
  onTestFinished(() => player.dispose());

  return {
    player,
    context,
    createAudioContext,
    oscillators: oscillators.nodes,
    noise: noise.nodes,
    filters: filters.nodes,
    gains: gains.nodes,
    outputs: () =>
      gains.nodes.filter((node) => node.connect.mock.calls[0]?.[0] === context.destination),
  };
}

function playAll(player: HoldemSoundPlayer) {
  player.unlock();
  player.playShuffle();
  player.playDeal();
  player.playCheck();
  player.playFold();
  player.playChips("call");
  player.playChips("bet");
  player.playChips("all-in");
  player.playTurnCue();
  player.playShowdown(true);
  player.playShowdown(false);
  player.playUiClick();
}

describe("HoldemSoundEngine", () => {
  it("opens once on demand and retries a suspended context after a rejected resume", () => {
    const { player, createAudioContext, context, gains } = createPlayer();
    expect(player.isMuted()).toBe(false);
    expect(createAudioContext).not.toHaveBeenCalled();
    context.state = "suspended";
    context.resume.mockRejectedValueOnce(new Error("Gesture required"));
    player.unlock();
    expect(gains).toHaveLength(0);
    player.playCheck();
    context.state = "running";
    player.unlock();
    expect(context.resume).toHaveBeenCalledTimes(2);
    expect(createAudioContext).toHaveBeenCalledTimes(1);
  });

  it.each(["suspended", "interrupted"])("drops cues while the context is %s", (state) => {
    const { player, context, gains, oscillators, noise, filters } = createPlayer();
    context.state = state;
    player.playDeal();
    player.playUiClick();
    expect(context.resume).toHaveBeenCalled();
    expect(gains).toHaveLength(0);
    expect(oscillators).toHaveLength(0);
    expect(noise).toHaveLength(0);
    expect(filters).toHaveLength(0);
    expect(context.createBuffer).not.toHaveBeenCalled();

    context.state = "running";
    player.playUiClick();
    expect(oscillators).toHaveLength(1);
    expect(oscillators[0]?.start).toHaveBeenCalledWith(context.currentTime);
    expect(noise).toHaveLength(0);
  });

  it("silences pending cues without muting the next output", () => {
    const { player, outputs, oscillators } = createPlayer();
    player.playDeal(1, 110, 500);
    const [pending] = outputs();
    expect(pending?.gain.value).toBe(1);

    player.cancelPending();
    expect(player.isMuted()).toBe(false);
    expect(pending?.gain.value).toBe(0);
    player.playUiClick();
    expect(outputs().map((node) => node.gain.value)).toEqual([0, 1]);
    expect(oscillators[0]?.start).toHaveBeenCalledWith(2);

    player.setMuted(true);
    player.cancelPending();
    expect(player.isMuted()).toBe(true);
  });

  it.each(["createOscillator", "createGain", "createBuffer"] as const)(
    "keeps gameplay running when %s throws synchronously",
    (factory) => {
      const { player, context } = createPlayer();
      context[factory].mockImplementationOnce(() => {
        throw new Error("Audio unavailable");
      });
      expect(() => player.playChips("call")).not.toThrow();
      expect(context[factory]).toHaveBeenCalled();
    },
  );

  it("suppresses all cues while muted, including pending audio across a quick toggle", () => {
    const audio = createPlayer(true);
    const { player, createAudioContext } = audio;
    expect(player.isMuted()).toBe(true);
    playAll(player);
    expect(createAudioContext).not.toHaveBeenCalled();

    player.setMuted(false);
    player.playDeal(1, 110, 500);
    const [output] = audio.outputs();
    expect(output?.gain.value).toBe(1);
    player.setMuted(true);
    playAll(player);
    expect(audio.noise).toHaveLength(1);
    expect(audio.oscillators).toHaveLength(0);
    expect(audio.gains).toHaveLength(2);

    player.setMuted(false);
    player.playUiClick();
    expect(output?.gain.value).toBe(0);
    expect(audio.oscillators).toHaveLength(1);
    expect(createAudioContext).toHaveBeenCalledTimes(1);
  });

  it("stays silent without Web Audio or when creation fails", () => {
    vi.stubGlobal("AudioContext", undefined);
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    for (const player of [
      new HoldemSoundEngine(),
      new HoldemSoundEngine({ createAudioContext: () => null }),
      new HoldemSoundEngine({
        createAudioContext: () => {
          throw new Error("Blocked");
        },
      }),
    ]) {
      expect(() => playAll(player)).not.toThrow();
      player.dispose();
    }
  });

  it("uses the browser context by default and leaves a closed context alone", () => {
    const audio = createPlayer();
    const player = new HoldemSoundEngine();
    onTestFinished(() => player.dispose());
    player.playUiClick();
    expect(audio.oscillators).toHaveLength(1);
    audio.context.state = "closed";
    player.playUiClick();
    player.dispose();
    expect(audio.oscillators).toHaveLength(1);
    expect(audio.context.close).not.toHaveBeenCalled();
  });

  it("closes once, ignores failure and never plays or reopens after disposal", () => {
    const audio = createPlayer();
    audio.context.close.mockRejectedValueOnce(new Error("Closed"));
    audio.player.unlock();
    audio.player.dispose();
    audio.player.dispose();
    playAll(audio.player);
    expect(audio.context.close).toHaveBeenCalledTimes(1);
    expect(audio.createAudioContext).toHaveBeenCalledTimes(1);
    expect(audio.gains).toHaveLength(0);
    expect(audio.oscillators).toHaveLength(0);
    expect(audio.noise).toHaveLength(0);
  });

  it("uses one noise buffer for nine increasingly spaced shuffle pulses", () => {
    const audio = createPlayer();
    audio.player.playShuffle();
    expect(audio.noise).toHaveLength(9);
    expect(audio.context.createBuffer).toHaveBeenCalledOnce();
    expect(audio.oscillators).toHaveLength(0);
    expect(audio.noise[0]?.start).toHaveBeenCalledWith(2);
    expect(audio.noise[4]?.start.mock.calls[0]?.[0]).toBeCloseTo(2.0883, 4);
    expect(audio.noise[8]?.start).toHaveBeenCalledWith(2.21);
    for (const filter of audio.filters) {
      expect(filter.type).toBe("highpass");
      expect(filter.frequency.setValueAtTime.mock.calls[0]?.[0]).toBe(2500);
    }
  });

  it("sweeps a bandpass for each deal, caps the count and honors both delays", () => {
    const audio = createPlayer();
    audio.player.playDeal(0);
    expect(audio.createAudioContext).not.toHaveBeenCalled();
    audio.player.playDeal(8, 75, 400);
    expect(audio.noise.map((node) => node.start.mock.calls[0]?.[0])).toEqual([
      2.4, 2.475, 2.55, 2.625, 2.7,
    ]);
    expect(audio.noise[0]?.stop.mock.calls[0]?.[0]).toBeCloseTo(2.475);
    expect(audio.filters[0]).toMatchObject({ type: "bandpass", Q: { value: 2.8 } });
    expect(audio.filters[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(900, 2.4);
    expect(audio.filters[0]?.frequency.exponentialRampToValueAtTime.mock.calls[0]?.[0]).toBe(2400);
    audio.player.playDeal(2);
    expect(audio.noise[6]?.start).toHaveBeenCalledWith(2.11);
    expect(audio.oscillators).toHaveLength(0);
  });

  it("plays two descending knocks for a check and a low-pass slide for a fold", () => {
    const audio = createPlayer();
    audio.player.playCheck();
    expect(audio.oscillators).toHaveLength(2);
    expect(audio.oscillators.map((node) => node.frequency.setValueAtTime.mock.calls[0])).toEqual([
      [210, 2],
      [235, 2.095],
    ]);
    expect(
      audio.oscillators.map(
        (node) => node.frequency.exponentialRampToValueAtTime.mock.calls[0]?.[0],
      ),
    ).toEqual([115, 120]);
    expect(audio.noise).toHaveLength(0);
    audio.player.playFold();
    expect(audio.noise).toHaveLength(1);
    expect(audio.noise[0]?.stop).toHaveBeenCalledWith(2.095);
    expect(audio.filters[0]?.type).toBe("lowpass");
    expect(audio.filters[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(1500, 2);
    expect(audio.filters[0]?.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(
      520,
      2.095,
    );
  });

  it.each([
    { intensity: "call", hits: 2, tones: 4 },
    { intensity: "bet", hits: 4, tones: 8 },
    { intensity: "all-in", hits: 6, tones: 13 },
  ] satisfies { intensity: ChipSoundIntensity; hits: number; tones: number }[])(
    "layers two resonances and a snap for each $intensity chip",
    ({ intensity, hits, tones }) => {
      const audio = createPlayer();
      audio.player.playChips(intensity);
      expect(audio.noise).toHaveLength(hits);
      expect(audio.oscillators).toHaveLength(tones);
      const frequencies = audio.oscillators.map(
        (node) => node.frequency.setValueAtTime.mock.calls[0]?.[0],
      );
      expect(frequencies).toContain(2150);
      expect(frequencies).toContain(3450);
      expect(audio.filters[0]?.type).toBe("highpass");
      expect(audio.filters[0]?.frequency.setValueAtTime.mock.calls[0]?.[0]).toBe(4000);
    },
  );

  it("raises the pitch of successive bet chips", () => {
    const audio = createPlayer();
    audio.player.playChips("bet");
    expect(audio.oscillators.at(-1)?.frequency.setValueAtTime.mock.calls[0]?.[0]).toBeGreaterThan(
      3450,
    );
  });

  it("adds a low descending impact before the all-in cascade", () => {
    const audio = createPlayer();
    audio.player.playChips("all-in");
    expect(audio.oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(125, 2);
    expect(audio.oscillators[0]?.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(
      52,
      2.14,
    );
  });

  it("distinguishes the turn triangle from the short UI tick", () => {
    const audio = createPlayer();
    audio.player.playTurnCue();
    audio.player.playUiClick();
    expect(audio.oscillators).toHaveLength(2);
    expect(audio.oscillators[0]?.type).toBe("triangle");
    expect(audio.oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(660, 2);
    expect(audio.oscillators[0]?.stop).toHaveBeenCalledWith(2.045);
    expect(audio.oscillators[1]?.frequency.setValueAtTime).toHaveBeenCalledWith(1100, 2);
    expect(audio.oscillators[1]?.stop).toHaveBeenCalledWith(2.018);
    expect(audio.noise).toHaveLength(0);
  });

  it("delays the filtered victory chord and chip sweep together", () => {
    const audio = createPlayer();
    audio.player.playShowdown(true, 500);
    const notes = audio.oscillators.filter((node) => node.type === "triangle");
    expect(notes.map((node) => node.frequency.setValueAtTime.mock.calls[0])).toEqual([
      [523.25, 2.5],
      [659.25, 2.58],
      [783.99, 2.66],
    ]);
    expect(audio.filters[0]?.type).toBe("lowpass");
    expect(audio.filters[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(2200, 2.5);
    expect(audio.noise).toHaveLength(3);
    expect(audio.noise[0]?.start.mock.calls[0]?.[0]).toBeGreaterThanOrEqual(2.5);
  });

  it("plays two descending notes without chips for a non-winner", () => {
    const audio = createPlayer();
    audio.player.playShowdown(false);
    expect(audio.oscillators.map((node) => node.frequency.setValueAtTime.mock.calls[0])).toEqual([
      [440, 2],
      [329.63, 2.095],
    ]);
    expect(audio.noise).toHaveLength(0);
  });
});
