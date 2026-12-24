/** 콜, 베팅, 올인에 따라 칩이 부딪히는 소리의 패턴을 구분합니다. */
export type ChipSoundIntensity = "call" | "bet" | "all-in";

/** 테이블 효과음과 재생 상태를 관리합니다. 모든 지연 시간은 밀리초 단위입니다. */
export interface HoldemSoundPlayer {
  /** 음소거 여부를 반환합니다. */
  isMuted(): boolean;
  /** 음소거를 켜면 재생 대기 중인 효과음도 들리지 않게 합니다. */
  setMuted(isMuted: boolean): void;
  /** 음소거 설정을 유지하면서 오디오 시계에 이미 예약한 효과음이 들리지 않게 합니다. */
  cancelPending(): void;
  /** 사용자가 조작할 때 소리를 내지 않고 오디오 재생을 준비합니다. */
  unlock(): void;
  /** 카드를 섞는 소리를 짧게 재생합니다. */
  playShuffle(): void;
  /** 지정한 초기 지연 시간과 간격에 맞춰 카드를 최대 5장까지 나눠 주는 소리를 재생합니다. */
  playDeal(count?: number, staggerMs?: number, initialDelayMs?: number): void;
  /** 테이블을 두 번 두드리는 소리를 재생합니다. */
  playCheck(): void;
  /** 카드가 미끄러져 나가는 소리를 재생합니다. */
  playFold(): void;
  /** 베팅 규모에 맞춰 칩이 부딪히는 소리를 재생합니다. */
  playChips(intensity: ChipSoundIntensity): void;
  /** 사용자 차례가 시작됐음을 소리로 알립니다. */
  playTurnCue(): void;
  /** 마지막 공용 카드를 공개한 뒤 사용자의 승패에 맞는 효과음을 재생합니다. */
  playShowdown(isViewerWin: boolean, delayMs?: number): void;
  /** 소리로 테이블 조작에 반응합니다. */
  playUiClick(): void;
  /** 오디오 자원을 해제하고 재생 기능을 영구적으로 비활성화합니다. */
  dispose(): void;
}

/** 테이블 효과음 합성에 필요한 재생 설정과 외부에서 주입할 함수를 지정합니다. */
export interface HoldemSoundEngineOptions {
  /**
   * `true`이면 음소거 상태로 시작합니다.
   *
   * @defaultValue `false`
   */
  readonly isInitiallyMuted?: boolean;
  /**
   * 잡음을 합성하고 카드 섞는 소리에 변화를 주기 위해 0 이상 1 미만의 난수를 제공합니다.
   *
   * @defaultValue `Math.random`
   */
  readonly rng?: () => number;
  /** 엔진이 소유할 오디오 컨텍스트를 생성합니다. 사용할 수 없으면 `null`을 반환합니다. */
  readonly createAudioContext?: () => AudioContext | null;
}

/** 음높이가 있는 소리나 필터를 거친 짧은 잡음을 나타냅니다. 주파수를 점진적으로 바꿀 수 있습니다. */
type Pulse = {
  readonly hz: number;
  readonly endHz?: number;
  readonly duration: number;
  readonly gain: number;
} & (
  | { readonly wave: "sine" | "triangle"; readonly cutoffHz?: number }
  | { readonly filter: BiquadFilterType; readonly q?: number }
);

/** 필요할 때 Web Audio 컨텍스트를 열고 오디오 시계에 맞춰 홀덤 효과음을 합성합니다. */
export class HoldemSoundEngine implements HoldemSoundPlayer {
  #context: AudioContext | null = null;
  #noiseBuffer: AudioBuffer | null = null;
  #output: GainNode | null = null;
  #isMuted: boolean;
  #isDisposed = false;
  readonly #rng: () => number;
  readonly #createAudioContext: () => AudioContext | null;

  /** 브라우저 오디오 API를 호출하지 않고 재생 설정을 저장합니다. */
  constructor(options: HoldemSoundEngineOptions = {}) {
    this.#isMuted = options.isInitiallyMuted ?? false;
    this.#rng = options.rng ?? Math.random;
    this.#createAudioContext =
      options.createAudioContext ??
      (() => (typeof AudioContext === "function" ? new AudioContext() : null));
  }

  /** {@inheritDoc HoldemSoundPlayer.isMuted} */
  isMuted(): boolean {
    return this.#isMuted;
  }

  /** {@inheritDoc HoldemSoundPlayer.setMuted} */
  setMuted(isMuted: boolean): void {
    this.#isMuted = isMuted;
    if (isMuted) {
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
    if (this.#isDisposed) {
      return;
    }
    this.#isDisposed = true;
    const context = this.#context;
    this.#context = null;
    this.#noiseBuffer = null;
    this.#output = null;
    if (context !== null && context.state !== "closed") {
      try {
        void context.close().catch(() => undefined);
      } catch {
        // Web Audio를 일부만 구현한 환경에서는 동기적으로 예외가 발생할 수도 있습니다.
      }
    }
  }

  /** 새 출력으로 재생을 재개해도 이전에 예약한 효과음이 들리지 않게 합니다. */
  #silenceOutput(): void {
    if (this.#output !== null) {
      try {
        this.#output.gain.value = 0;
      } catch {
        // 브라우저가 게인 변경을 거부해도 출력 노드를 폐기합니다.
      }
      this.#output = null;
    }
  }

  /** 브라우저가 처음에 오디오 재생을 차단하면 사용자가 다음에 조작할 때 다시 시도합니다. */
  #getContext(): AudioContext | null {
    if (this.#isMuted || this.#isDisposed) {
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

  /** 효과음 하나를 구성하는 모든 소리를 오디오 시계의 같은 시점을 기준으로 예약합니다. */
  #schedule(play: (context: AudioContext, now: number) => void): void {
    const context = this.#getContext();
    if (context === null || context.state !== "running") {
      return;
    }

    try {
      play(context, context.currentTime);
    } catch {
      // 오디오 오류가 발생해도 게임은 계속 진행해야 합니다.
    }
  }

  /** 짧은 잡음에 세라믹 칩의 공명음 두 개를 겹쳐 재생합니다. */
  #chip(context: AudioContext, start: number, pitch: number): void {
    this.#pulse(context, start, { wave: "sine", hz: 2150 * pitch, duration: 0.028, gain: 0.085 });
    this.#pulse(context, start, { wave: "sine", hz: 3450 * pitch, duration: 0.028, gain: 0.045 });
    this.#pulse(context, start, { filter: "highpass", hz: 4000, duration: 0.012, gain: 0.055 });
  }

  /** 카드가 미끄러지는 소리 중 가장 긴 소리까지 낼 수 있는 모노 잡음 샘플을 재사용합니다. */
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

  /** 음량이 빠르게 커진 뒤 지수적으로 감소하도록 음원 하나의 재생을 예약합니다. 시간 단위는 초입니다. */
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
