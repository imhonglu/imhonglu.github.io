// cspell:words holdem preflop
import { setImmediate } from "node:timers/promises";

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

/** 팩토리별로 노드 인스턴스의 타입을 유지하면서 생성 순서대로 저장합니다. */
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

/** Web Audio 그래프와 0이 아닌 시각에서 시작하는 오디오 시계에 예약한 이벤트를 기록합니다. */
function createPlayer(isInitiallyMuted = false, now = Date.now, rng = () => 0.25) {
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
  const player = new HoldemSoundEngine({
    isInitiallyMuted,
    createAudioContext,
    now,
    rng,
  });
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

/** 오디오 시계가 멈춘 동안의 경과 시간과 재개 시점을 직접 제어합니다. */
function createSuspendedPlayer() {
  const now = vi.fn<() => number>(() => 0);
  const audio = createPlayer(false, now);
  const pending = Promise.withResolvers<void>();
  audio.context.state = "suspended";
  audio.context.resume.mockReturnValue(pending.promise);
  onTestFinished(() => pending.resolve());

  return {
    ...audio,
    now,
    resume: async (elapsedMs = 0) => {
      now.mockReturnValue(elapsedMs);
      audio.context.state = "running";
      pending.resolve();
      await pending.promise;
    },
  };
}

/** 재개 요청과 완료 콜백에서 처리하지 않은 거부를 기록합니다. */
function trackUnhandledRejections() {
  const unhandled = vi.fn<() => void>();
  process.on("unhandledRejection", unhandled);
  onTestFinished(() => {
    process.off("unhandledRejection", unhandled);
  });
  return unhandled;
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
  it("opens once on demand and retries a suspended context after a rejected resume", async () => {
    const { player, createAudioContext, context, gains } = createPlayer();
    const unhandled = trackUnhandledRejections();
    expect(player.isMuted()).toBe(false);
    expect(createAudioContext).not.toHaveBeenCalled();
    context.state = "suspended";
    context.resume.mockRejectedValueOnce(new Error("Gesture required"));
    player.unlock();
    await setImmediate();
    expect(unhandled).not.toHaveBeenCalled();
    expect(gains).toHaveLength(0);
    player.playCheck();
    expect(context.resume).toHaveBeenCalledTimes(2);
    context.state = "running";
    player.unlock();
    expect(context.resume).toHaveBeenCalledTimes(2);
    expect(createAudioContext).toHaveBeenCalledTimes(1);
  });

  it("handles a clock failure during resume without leaking a rejection", async () => {
    const { player, now, resume, oscillators } = createSuspendedPlayer();
    const unhandled = trackUnhandledRejections();
    player.playUiClick();
    now.mockImplementationOnce(() => {
      throw new Error("Clock unavailable");
    });

    await resume();
    await setImmediate();
    expect(unhandled).not.toHaveBeenCalled();
    expect(oscillators).toHaveLength(0);
    player.playUiClick();
    expect(oscillators).toHaveLength(1);
  });

  it("uses the monotonic clock even when the system clock jumps forward", async () => {
    const { context, oscillators } = createPlayer();
    using wallClock = vi.spyOn(Date, "now").mockReturnValue(0);
    using clock = vi.spyOn(performance, "now").mockReturnValue(0);
    const player = new HoldemSoundEngine();
    onTestFinished(() => player.dispose());
    context.state = "suspended";
    const resumed = Promise.resolve();
    context.resume.mockReturnValueOnce(resumed);
    player.playTurnCue();

    wallClock.mockReturnValue(10_000);
    clock.mockReturnValue(250);
    context.state = "running";
    await resumed;
    expect(oscillators).toHaveLength(1);
  });

  it("skips only the cue whose scheduling clock throws", async () => {
    const { player, now, resume, oscillators } = createSuspendedPlayer();
    now.mockImplementationOnce(() => {
      throw new Error("Clock unavailable");
    });

    expect(() => player.playTurnCue()).not.toThrow();
    player.playUiClick();
    expect(now).toHaveBeenCalledTimes(2);
    await resume(100);
    expect(now).toHaveBeenCalledTimes(3);
    expect(oscillators).toHaveLength(1);
    expect(oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(1100, 2);
  });

  it("keeps valid cues when a later scheduling time is NaN", async () => {
    const { player, now, resume, oscillators } = createSuspendedPlayer();
    player.playTurnCue();
    now.mockReturnValueOnce(NaN);
    player.playUiClick();
    await resume(100);
    expect(oscillators).toHaveLength(1);
    expect(oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(660, 2);
  });

  it.each([-10_000, NaN, Infinity])(
    "discards cues when the resume clock reads %s",
    async (time) => {
      const { player, resume, oscillators } = createSuspendedPlayer();
      player.playTurnCue();
      await resume(time);
      expect(oscillators).toHaveLength(0);
    },
  );

  it("prunes a future cue even if the clock catches up before playback", async () => {
    const { player, now, resume, oscillators } = createSuspendedPlayer();
    now.mockReturnValue(100);
    player.playTurnCue();
    now.mockReturnValue(0);
    player.playUiClick();
    await resume(100);
    expect(oscillators).toHaveLength(1);
    expect(oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(1100, 2);
  });

  it.each(["suspended", "interrupted"])("holds cues while the context is %s", async (state) => {
    const { player, context, gains, oscillators, noise, filters, now } = createSuspendedPlayer();
    context.state = state;
    const resumed = Promise.resolve();
    context.resume.mockReturnValue(resumed);
    player.playDeal();
    player.playUiClick();
    await resumed;
    expect(context.resume).toHaveBeenCalled();
    expect(gains).toHaveLength(0);
    expect(oscillators).toHaveLength(0);
    expect(noise).toHaveLength(0);
    expect(filters).toHaveLength(0);
    expect(context.createBuffer).not.toHaveBeenCalled();

    now.mockReturnValue(251);
    context.state = "running";
    player.playUiClick();
    expect(oscillators).toHaveLength(1);
    expect(oscillators[0]?.start).toHaveBeenCalledWith(context.currentTime);
    expect(noise).toHaveLength(0);
  });

  it("plays the first click at the resumed audio time after exactly 250 ms", async () => {
    const { player, context, oscillators, resume } = createSuspendedPlayer();
    player.playUiClick();
    expect(oscillators).toHaveLength(0);

    context.currentTime = 3;
    await resume(250);
    expect(oscillators).toHaveLength(1);
    expect(oscillators[0]?.start).toHaveBeenCalledWith(3);
  });

  it("discards a page-load cue when audio resumes after 251 ms", async () => {
    const { player, noise, resume } = createSuspendedPlayer();
    player.playDeal();
    await resume(251);
    expect(noise).toHaveLength(0);
  });

  it("plays only the 250 ms cue when another cue has waited 251 ms", async () => {
    const { player, now, resume, oscillators } = createSuspendedPlayer();
    player.playTurnCue();
    now.mockReturnValue(1);
    player.playUiClick();

    await resume(251);
    expect(oscillators).toHaveLength(1);
    expect(oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(1100, 2);
  });

  it.each([
    { elapsedMs: 100, dealAt: 2.42, showdownAt: 4.2 },
    { elapsedMs: 200, dealAt: 2.32, showdownAt: 4.1 },
    { elapsedMs: 250, dealAt: 2.27, showdownAt: 4.05 },
  ])(
    "deducts $elapsedMs ms from deal and showdown delays",
    async ({ elapsedMs, dealAt, showdownAt }) => {
      const { player, resume, noise, oscillators } = createSuspendedPlayer();
      player.playDeal(1, 0, 520);
      player.playShowdown(true, 2300);

      await resume(elapsedMs);
      expect(noise[0]?.start.mock.calls[0]?.[0]).toBeCloseTo(dealAt, 6);
      expect(oscillators[0]?.start.mock.calls[0]?.[0]).toBeCloseTo(showdownAt, 6);
    },
  );

  it("starts overdue cues immediately and preserves the spacing between cards", async () => {
    const { player, resume, noise, oscillators } = createSuspendedPlayer();
    player.playDeal(2, 110, 120);
    player.playShowdown(false, 100);

    await resume(200);
    expect(noise.map((node) => node.start.mock.calls[0]?.[0])).toEqual([2, 2.11]);
    expect(oscillators[0]?.start).toHaveBeenCalledWith(2);
  });

  it("uses the same 250 ms deadline even if the first cue takes 1 ms to synthesize", async () => {
    const { player, context, now, resume, noise, oscillators } = createSuspendedPlayer();
    const createBufferSource = context.createBufferSource;
    context.createBufferSource = () => {
      now.mockReturnValue(251);
      return createBufferSource();
    };
    player.playDeal();
    player.playUiClick();

    await resume(250);
    expect(noise).toHaveLength(1);
    expect(oscillators).toHaveLength(1);
  });

  it.each(["setMuted", "cancelPending", "dispose"] as const)(
    "discards cues on %s before playback resumes",
    async (operation) => {
      const { player, oscillators, resume } = createSuspendedPlayer();
      player.playUiClick();
      if (operation === "setMuted") {
        player.setMuted(true);
        player.setMuted(false);
      } else {
        player[operation]();
      }

      await resume();
      expect(oscillators).toHaveLength(0);
    },
  );

  it.each(["automatic", "unlock"])(
    "plays queued cues once when %s resume finishes first",
    async (first) => {
      const { player, context, oscillators, resume } = createSuspendedPlayer();
      player.playTurnCue();
      player.playUiClick();
      expect(context.resume).toHaveBeenCalledOnce();
      const unlock = Promise.withResolvers<void>();
      onTestFinished(() => unlock.resolve());
      context.resume.mockReturnValueOnce(unlock.promise);
      player.unlock();
      expect(context.resume).toHaveBeenCalledTimes(2);

      const resumeUnlock = async () => {
        context.state = "running";
        unlock.resolve();
        await unlock.promise;
      };
      const finishFirst = first === "automatic" ? resume : resumeUnlock;
      const finishLast = first === "automatic" ? resumeUnlock : resume;
      await finishFirst();
      expect(oscillators.map((node) => node.type)).toEqual(["triangle", "sine"]);
      await finishLast();
      expect(oscillators).toHaveLength(2);
    },
  );

  it("retries on click or keydown while the touch pointerdown unlock is pending", async () => {
    const { player, context, oscillators, resume } = createSuspendedPlayer();
    const pointerDown = Promise.withResolvers<void>();
    onTestFinished(() => pointerDown.resolve());
    context.resume.mockReturnValueOnce(pointerDown.promise);
    player.unlock();
    player.playTurnCue();
    expect(context.resume).toHaveBeenCalledOnce();

    player.unlock();
    expect(context.resume).toHaveBeenCalledTimes(2);
    await resume();
    expect(oscillators).toHaveLength(1);
    pointerDown.resolve();
    await pointerDown.promise;
    expect(oscillators).toHaveLength(1);
  });

  it("keeps the unlock request pending when the earlier resume rejects", async () => {
    const { player, context, noise, oscillators, resume } = createSuspendedPlayer();
    context.resume.mockRejectedValueOnce(new Error("Gesture required"));
    player.playDeal();
    player.unlock();
    await setImmediate();

    player.playUiClick();
    expect(context.resume).toHaveBeenCalledTimes(2);
    await resume();
    expect(noise).toHaveLength(1);
    expect(oscillators).toHaveLength(1);
  });

  it("plays queued cues before a new cue when running before resume settles", async () => {
    const { player, context, oscillators, resume } = createSuspendedPlayer();
    player.playTurnCue();
    context.state = "running";
    player.playUiClick();
    expect(oscillators.map((node) => node.frequency.setValueAtTime.mock.calls[0]?.[0])).toEqual([
      660, 1100,
    ]);
    await resume();
    expect(oscillators).toHaveLength(2);
  });

  it("resumes all 17 cues of a six-player preflop all-in with one request", async () => {
    const { player, context, filters, oscillators, resume } = createSuspendedPlayer();
    player.playChips("all-in");
    for (let i = 0; i < 15; i++) {
      player.playDeal(1, 0, i * 100);
    }
    player.playShowdown(false, 1500);

    await resume();
    expect(oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(125, 2);
    expect(filters.filter((filter) => filter.type === "bandpass")).toHaveLength(15);
    expect(oscillators.at(-2)?.start).toHaveBeenCalledWith(3.5);
    expect(oscillators.at(-1)?.type).toBe("triangle");
    expect(context.resume).toHaveBeenCalledOnce();
  });

  it("keeps only the 24 newest cues while suspended", async () => {
    const { player, noise, oscillators, resume } = createSuspendedPlayer();
    player.playDeal();
    player.playCheck();
    player.playTurnCue();
    for (let i = 0; i < 23; i++) {
      player.playUiClick();
    }
    await resume();
    expect(noise).toHaveLength(0);
    expect(oscillators).toHaveLength(24);
    expect(oscillators[0]?.type).toBe("triangle");
  });

  it("retries on unlock after a synchronous resume failure", async () => {
    const { player, context, oscillators, resume } = createSuspendedPlayer();
    context.resume.mockImplementationOnce(() => {
      throw new Error("Gesture required");
    });
    player.playUiClick();
    player.unlock();
    await resume();
    expect(oscillators).toHaveLength(1);
  });

  it("skips the remaining cues when playback cancels the pending batch", async () => {
    const { player, context, noise, oscillators, resume } = createSuspendedPlayer();
    player.playDeal(2);
    player.playUiClick();
    const createBufferSource = context.createBufferSource;
    context.createBufferSource = () => {
      player.cancelPending();
      return createBufferSource();
    };

    await resume();
    expect(noise).toHaveLength(1);
    expect(oscillators).toHaveLength(0);
  });

  it.each(["setMuted", "cancelPending", "dispose"] as const)(
    "does not recreate the output after %s during the first deal pulse",
    (operation) => {
      const { player, context, outputs, noise } = createPlayer();
      const createBufferSource = context.createBufferSource;
      context.createBufferSource = () => {
        if (operation === "setMuted") {
          player.setMuted(true);
        } else {
          player[operation]();
        }
        return createBufferSource();
      };

      player.playDeal(2);
      expect(outputs()).toHaveLength(1);
      expect(noise).toHaveLength(1);
    },
  );

  it("creates no output when the first shuffle draw mutes playback", () => {
    const rng = vi.fn<() => number>(() => 0.25);
    const { player, outputs } = createPlayer(false, Date.now, rng);
    rng.mockImplementationOnce(() => {
      player.setMuted(true);
      return 0.25;
    });

    player.playShuffle();
    expect(player.isMuted()).toBe(true);
    expect(outputs()).toHaveLength(0);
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
    for (const options of [
      undefined,
      { createAudioContext: () => null },
      {
        createAudioContext: () => {
          throw new Error("Blocked");
        },
      },
    ]) {
      const player = new HoldemSoundEngine(options);
      onTestFinished(() => player.dispose());
      expect(() => playAll(player)).not.toThrow();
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
