/** Chip impact patterns for calling, betting or committing the full stack. */
export type ChipSoundIntensity = "call" | "bet" | "all-in";

/** Table sounds and their playback lifecycle. All delays are in milliseconds. */
export interface HoldemSoundPlayer {
  /** Reports whether playback is muted. */
  isMuted(): boolean;
  /** Silences pending sounds when muted. */
  setMuted(muted: boolean): void;
  /** Silences cues already scheduled on the audio clock without changing mute state. */
  cancelPending(): void;
  /** Prepares audio during a user gesture without playing a sound. */
  unlock(): void;
  /** Plays a short deck shuffle. */
  playShuffle(): void;
  /** Deals up to five cards with a configurable interval and initial delay. */
  playDeal(count?: number, staggerMs?: number, initialDelayMs?: number): void;
  /** Plays a double knock on the table. */
  playCheck(): void;
  /** Plays the sound of cards sliding away. */
  playFold(): void;
  /** Plays chip impacts matching the size of the action. */
  playChips(intensity: ChipSoundIntensity): void;
  /** Signals the start of the viewer's turn. */
  playTurnCue(): void;
  /** Plays the viewer's outcome after the final board reveal. */
  playShowdown(isViewerWin: boolean, delayMs?: number): void;
  /** Acknowledges a table control. */
  playUiClick(): void;
  /** Releases audio resources and permanently disables playback. */
  dispose(): void;
}

/** Playback preferences and injectable sources for procedural table sounds. */
export interface HoldemSoundEngineOptions {
  /** Starts muted when true. Defaults to false. */
  readonly initialMuted?: boolean;
  /** Supplies draws in [0, 1) for noise and shuffle variation. Defaults to Math.random. */
  readonly rng?: () => number;
  /** Creates a context owned by the engine, or returns null when unavailable. */
  readonly createAudioContext?: () => AudioContext | null;
}

/** A pitched tone or filtered noise burst with an optional frequency sweep. */
type Pulse = {
  readonly hz: number;
  readonly endHz?: number;
  readonly duration: number;
  readonly gain: number;
} & (
  | { readonly wave: "sine" | "triangle"; readonly cutoffHz?: number }
  | { readonly filter: BiquadFilterType; readonly q?: number }
);

/** Synthesizes Hold'em cues on a lazily opened Web Audio clock. */
export class HoldemSoundEngine implements HoldemSoundPlayer {
  #context: AudioContext | null = null;
  #noiseBuffer: AudioBuffer | null = null;
  #output: GainNode | null = null;
  #muted: boolean;
  #disposed = false;
  readonly #rng: () => number;
  readonly #createAudioContext: () => AudioContext | null;

  /** Stores playback preferences without accessing browser audio APIs. */
  constructor(options: HoldemSoundEngineOptions = {}) {
    this.#muted = options.initialMuted ?? false;
    this.#rng = options.rng ?? Math.random;
    this.#createAudioContext =
      options.createAudioContext ??
      (() => (typeof AudioContext === "function" ? new AudioContext() : null));
  }

  /** {@inheritDoc HoldemSoundPlayer.isMuted} */
  isMuted(): boolean {
    return this.#muted;
  }

  /** {@inheritDoc HoldemSoundPlayer.setMuted} */
  setMuted(muted: boolean): void {
    this.#muted = muted;
    if (muted) {
      this.#silenceOutput();
    }
  }

  /** {@inheritDoc HoldemSoundPlayer.cancelPending} */
  cancelPending(): void {
    this.#silenceOutput();
  }

  /** {@inheritDoc HoldemSoundPlayer.unlock} */
  unlock(): void {
    this.#getContext();
  }

  /** {@inheritDoc HoldemSoundPlayer.playShuffle} */
  playShuffle(): void {
    this.#schedule((context, now) => {
      for (let i = 0; i < 9; i++) {
        this.#pulse(context, now + (i / 8) ** 1.25 * 0.21, {
          filter: "highpass",
          hz: 2200 + this.#rng() * 1200,
          duration: 0.032,
          gain: 0.075,
        });
      }
    });
  }

  /** {@inheritDoc HoldemSoundPlayer.playDeal} */
  playDeal(count = 1, staggerMs = 110, initialDelayMs = 0): void {
    const cards = Math.min(5, Math.floor(count));
    if (cards <= 0) {
      return;
    }
    this.#schedule((context, now) => {
      for (let i = 0; i < cards; i++) {
        this.#pulse(context, now + (initialDelayMs + i * staggerMs) / 1000, {
          filter: "bandpass",
          hz: 900,
          endHz: 2400,
          q: 2.8,
          duration: 0.075,
          gain: 0.14,
        });
      }
    });
  }

  /** {@inheritDoc HoldemSoundPlayer.playCheck} */
  playCheck(): void {
    this.#schedule((context, now) => {
      this.#pulse(context, now, { wave: "sine", hz: 210, endHz: 115, duration: 0.08, gain: 0.16 });
      this.#pulse(context, now + 0.095, {
        wave: "sine",
        hz: 235,
        endHz: 120,
        duration: 0.08,
        gain: 0.16,
      });
    });
  }

  /** {@inheritDoc HoldemSoundPlayer.playFold} */
  playFold(): void {
    this.#schedule((context, now) => {
      this.#pulse(context, now, {
        filter: "lowpass",
        hz: 1500,
        endHz: 520,
        duration: 0.095,
        gain: 0.11,
      });
    });
  }

  /** {@inheritDoc HoldemSoundPlayer.playChips} */
  playChips(intensity: ChipSoundIntensity): void {
    this.#schedule((context, now) => {
      if (intensity === "all-in") {
        this.#pulse(context, now, { wave: "sine", hz: 125, endHz: 52, duration: 0.14, gain: 0.2 });
      }
      const count = { call: 2, bet: 4, "all-in": 6 }[intensity];
      for (let i = 0; i < count; i++) {
        const offset = intensity === "all-in" ? 0.018 + i * 0.032 : i * 0.046;
        this.#chip(context, now + offset, intensity === "bet" ? 1 + i * 0.015 : 1);
      }
    });
  }

  /** {@inheritDoc HoldemSoundPlayer.playTurnCue} */
  playTurnCue(): void {
    this.#schedule((context, now) => {
      this.#pulse(context, now, { wave: "triangle", hz: 660, duration: 0.045, gain: 0.055 });
    });
  }

  /** {@inheritDoc HoldemSoundPlayer.playShowdown} */
  playShowdown(isViewerWin: boolean, delayMs = 0): void {
    this.#schedule((context, now) => {
      const start = now + delayMs / 1000;
      const notes = isViewerWin ? [523.25, 659.25, 783.99] : [440, 329.63];
      const interval = isViewerWin ? 0.08 : 0.095;
      for (const [i, hz] of notes.entries()) {
        this.#pulse(context, start + i * interval, {
          wave: "triangle",
          hz,
          cutoffHz: 2200,
          duration: 0.32,
          gain: 0.065,
        });
      }
      if (isViewerWin) {
        for (let i = 0; i < 3; i++) {
          this.#chip(context, start + 0.19 + i * 0.03, 1 + i * 0.02);
        }
      }
    });
  }

  /** {@inheritDoc HoldemSoundPlayer.playUiClick} */
  playUiClick(): void {
    this.#schedule((context, now) => {
      this.#pulse(context, now, { wave: "sine", hz: 1100, duration: 0.018, gain: 0.04 });
    });
  }

  /** {@inheritDoc HoldemSoundPlayer.dispose} */
  dispose(): void {
    if (this.#disposed) {
      return;
    }
    this.#disposed = true;
    const context = this.#context;
    this.#context = null;
    this.#noiseBuffer = null;
    this.#output = null;
    if (context !== null && context.state !== "closed") {
      try {
        void context.close().catch(() => undefined);
      } catch {
        // A partial Web Audio implementation can also fail synchronously.
      }
    }
  }

  /** Keeps scheduled cues silent when playback resumes on a fresh output. */
  #silenceOutput(): void {
    if (this.#output !== null) {
      try {
        this.#output.gain.value = 0;
      } catch {
        // Discard the output even if the browser rejects the gain change.
      }
      this.#output = null;
    }
  }

  /** Retries on a later user gesture when the browser initially blocks audio. */
  #getContext(): AudioContext | null {
    if (this.#muted || this.#disposed) {
      return null;
    }
    try {
      const context = (this.#context ??= this.#createAudioContext());
      if (context === null || context.state === "closed") {
        return null;
      }
      if (context.state !== "running") {
        void context.resume().catch(() => undefined);
      }
      return context;
    } catch {
      return null;
    }
  }

  /** Anchors every part of one cue to the same instant on the audio clock. */
  #schedule(play: (context: AudioContext, now: number) => void): void {
    const context = this.#getContext();
    if (context === null || context.state !== "running") {
      return;
    }

    try {
      play(context, context.currentTime);
    } catch {
      // Optional audio failures must never interrupt gameplay.
    }
  }

  /** Layers two ceramic resonances over a short noise transient. */
  #chip(context: AudioContext, start: number, pitch: number): void {
    this.#pulse(context, start, { wave: "sine", hz: 2150 * pitch, duration: 0.028, gain: 0.085 });
    this.#pulse(context, start, { wave: "sine", hz: 3450 * pitch, duration: 0.028, gain: 0.045 });
    this.#pulse(context, start, { filter: "highpass", hz: 4000, duration: 0.012, gain: 0.055 });
  }

  /** Reuses a mono noise sample long enough for the longest paper slide. */
  #noise(context: AudioContext): AudioBuffer {
    if (this.#noiseBuffer === null) {
      const buffer = context.createBuffer(
        1,
        Math.ceil(context.sampleRate * 0.1),
        context.sampleRate,
      );
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) {
        samples[i] = this.#rng() * 2 - 1;
      }
      this.#noiseBuffer = buffer;
    }
    return this.#noiseBuffer;
  }

  /** Schedules one source with a short attack and exponential decay. Times are in seconds. */
  #pulse(context: AudioContext, start: number, pulse: Pulse): void {
    const end = start + pulse.duration;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(pulse.gain, start + 0.002);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    if (this.#output === null) {
      this.#output = context.createGain();
      this.#output.connect(context.destination);
    }
    envelope.connect(this.#output);

    let source: AudioScheduledSourceNode;
    let frequency: AudioParam;
    if ("wave" in pulse) {
      const oscillator = context.createOscillator();
      oscillator.type = pulse.wave;
      if (pulse.cutoffHz !== undefined) {
        const filter = context.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(pulse.cutoffHz, start);
        oscillator.connect(filter);
        filter.connect(envelope);
      } else {
        oscillator.connect(envelope);
      }
      source = oscillator;
      frequency = oscillator.frequency;
    } else {
      const noise = context.createBufferSource();
      noise.buffer = this.#noise(context);
      const filter = context.createBiquadFilter();
      filter.type = pulse.filter;
      if (pulse.q !== undefined) {
        filter.Q.value = pulse.q;
      }
      noise.connect(filter);
      filter.connect(envelope);
      source = noise;
      frequency = filter.frequency;
    }

    frequency.setValueAtTime(pulse.hz, start);
    if (pulse.endHz !== undefined) {
      frequency.exponentialRampToValueAtTime(pulse.endHz, end);
    }
    source.start(start);
    source.stop(end);
  }
}
