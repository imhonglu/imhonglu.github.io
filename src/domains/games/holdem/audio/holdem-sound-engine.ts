/** 콜, 베팅, 올인에 따라 칩이 부딪히는 소리의 패턴을 구분합니다. */
export type ChipSoundIntensity = "call" | "bet" | "all-in";

/** 테이블 효과음과 재생 상태를 관리합니다. 모든 지연 시간은 밀리초 단위입니다. */
export interface HoldemSoundPlayer {
  /** 음소거 여부를 반환합니다. */
  isMuted(): boolean;
  /** 음소거를 켜면 재생 대기 중인 효과음도 들리지 않게 합니다. */
  setMuted(isMuted: boolean): void;
  /** 음소거 설정을 유지하면서 재개를 기다리거나 이미 예약한 효과음을 취소합니다. */
  cancelPending(): void;
  /** 사용자가 조작할 때 오디오 재생을 준비하고 재개되면 대기 중인 효과음을 재생합니다. */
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
  /**
   * 오디오 재개를 기다린 시간을 측정할 시각을 밀리초 단위로 제공합니다.
   *
   * @defaultValue 단조 시계인 `performance.now`를 사용하며, 지원하지 않는 환경에서는 `Date.now`를 사용합니다.
   */
  readonly now?: () => number;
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

/** 오디오 시각(초)과 재개 대기 시간(밀리초)을 기준으로 효과음을 예약합니다. */
type PlayCue = (context: AudioContext, now: number, elapsedMs: number) => void;

const MAX_RESUME_PLAY_DELAY_MS = 250;
// 6인 프리플롭 올인 한 번에 액션 1건, 홀 카드 10건, 공용 카드 5건, 정산 1건이 이어집니다.
const MAX_PENDING_RESUME_CUES = 24;

/** 시계가 뒤로 이동하거나 경과 시간을 계산할 수 없으면 효과음을 만료된 것으로 봅니다. */
function isWithinResumeWindow(scheduledAt: number, nowMs: number): boolean {
  const elapsed = nowMs - scheduledAt;
  return Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= MAX_RESUME_PLAY_DELAY_MS;
}

/**
 * 필요할 때 Web Audio 컨텍스트를 열고 오디오 시계에 맞춰 홀덤 효과음을 합성합니다.
 *
 * @remarks
 * 오디오 재개를 기다리는 동안 최근 효과음 최대 24건을 보관합니다. 자동 재개 요청은
 * 공유하며, 사용자 입력으로 `unlock()`을 호출하면 이전 요청이 끝나기 전에도 재시도합니다.
 * 재개 시 대기 시간이 0~250ms인 효과음을 요청 순서대로 한 번씩 재생합니다.
 * 화면과 소리가 맞도록 카드 배분과 정산 효과음의 초기 지연에서 각 효과음의 대기 시간을 뺍니다.
 * 음소거를 켜거나 `cancelPending()` 또는 `dispose()`를 호출하면 대기 중인 효과음이 무효화됩니다.
 */
export class HoldemSoundEngine implements HoldemSoundPlayer {
  #context: AudioContext | null = null;
  #noiseBuffer: AudioBuffer | null = null;
  #output: GainNode | null = null;
  #isMuted: boolean;
  #isDisposed = false;
  #epoch = 0;
  #activeEpoch: number | null = null;
  #resumePromise: Promise<void> | null = null;
  #pendingResume: {
    readonly epoch: number;
    readonly scheduledAt: number;
    readonly play: PlayCue;
  }[] = [];
  readonly #now: () => number;
  readonly #rng: () => number;
  readonly #createAudioContext: () => AudioContext | null;

  /** 브라우저 오디오 API를 호출하지 않고 재생 설정을 저장합니다. */
  constructor(options: HoldemSoundEngineOptions = {}) {
    this.#isMuted = options.isInitiallyMuted ?? false;
    this.#now =
      options.now ??
      (() =>
        typeof performance === "object" && typeof performance.now === "function"
          ? performance.now()
          : Date.now());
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
    this.#getContext(true);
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
    this.#schedule((context, now, elapsedMs) => {
      const remainingMs = Math.max(0, initialDelayMs - elapsedMs);
      for (let i = 0; i < cards; i++) {
        this.#pulse(context, now + (remainingMs + i * staggerMs) / 1000, {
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
    this.#schedule((context, now, elapsedMs) => {
      const start = now + Math.max(0, delayMs - elapsedMs) / 1000;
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
    this.#cancelResumeCues();
    this.#resumePromise = null;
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

  /** 대기열에서 이미 꺼낸 효과음도 취소할 수 있도록 세대를 바꿉니다. */
  #cancelResumeCues(): void {
    this.#epoch += 1;
    this.#pendingResume.length = 0;
  }

  /** 새 출력으로 재생을 재개해도 이전에 예약한 효과음이 들리지 않게 합니다. */
  #silenceOutput(): void {
    this.#cancelResumeCues();
    if (this.#output !== null) {
      try {
        this.#output.gain.value = 0;
      } catch {
        // 브라우저가 게인 변경을 거부해도 출력 노드를 폐기합니다.
      }
      this.#output = null;
    }
  }

  /** 재개 요청을 공유하되 사용자 입력 시에는 이전 요청이 끝나기 전에도 재시도합니다. */
  #getContext(isGesture = false): AudioContext | null {
    if (this.#isMuted || this.#isDisposed) {
      return null;
    }
    try {
      this.#context ??= this.#createAudioContext();
    } catch {
      return null;
    }

    const context = this.#context;
    if (context === null || context.state === "closed") {
      return null;
    }
    if (context.state !== "running" && (this.#resumePromise === null || isGesture)) {
      try {
        const pending = context.resume();
        this.#resumePromise = pending;
        void pending
          .then(() => this.#flushPending(context))
          .catch(() => undefined)
          .finally(() => {
            if (this.#resumePromise === pending) {
              this.#resumePromise = null;
            }
          });
      } catch {
        // 재개 요청이 동기적으로 실패해도 다음 사용자 입력에서 다시 시도합니다.
      }
    }
    return context;
  }

  /** 시계를 읽을 수 없거나 시각이 유한하지 않으면 `null`을 반환합니다. */
  #readNow(): number | null {
    try {
      const value = this.#now();
      return Number.isFinite(value) ? value : null;
    } catch {
      return null;
    }
  }

  /** 재개 완료 알림보다 먼저 재생할 수 있게 되면 대기 중인 효과음을 새 효과음보다 먼저 예약합니다. */
  #schedule(play: PlayCue): void {
    const context = this.#getContext();
    if (context === null) {
      return;
    }
    if (context.state === "running") {
      this.#flushPending(context);
      this.#playSafely(context, play, 0);
      return;
    }

    const scheduledAt = this.#readNow();
    if (scheduledAt === null) {
      return;
    }

    this.#prunePending(scheduledAt);
    this.#pendingResume.push({ epoch: this.#epoch, scheduledAt, play });
    if (this.#pendingResume.length > MAX_PENDING_RESUME_CUES) {
      this.#pendingResume.shift();
    }
  }

  /** 새 효과음을 추가하기 전에 대기 시간이 유효 범위를 벗어난 항목을 제거합니다. */
  #prunePending(nowMs: number): void {
    this.#pendingResume = this.#pendingResume.filter((entry) =>
      isWithinResumeWindow(entry.scheduledAt, nowMs),
    );
  }

  /** 엔진이 소유한 컨텍스트가 재생 중이고 음소거나 폐기로 재생이 차단되지 않았는지 확인합니다. */
  #canPlay(context: AudioContext): boolean {
    return (
      !this.#isMuted &&
      !this.#isDisposed &&
      this.#context === context &&
      context.state === "running"
    );
  }

  /** 같은 재개 시각을 기준으로 대기 시간을 판정하고 아직 취소되지 않은 효과음을 순서대로 한 번씩 재생합니다. */
  #flushPending(context: AudioContext): void {
    if (!this.#canPlay(context) || this.#pendingResume.length === 0) {
      return;
    }

    const pending = this.#pendingResume;
    this.#pendingResume = [];
    const resumedAt = this.#readNow();
    if (resumedAt === null) {
      return;
    }

    for (const entry of pending) {
      if (
        isWithinResumeWindow(entry.scheduledAt, resumedAt) &&
        entry.epoch === this.#epoch &&
        this.#canPlay(context)
      ) {
        const elapsedMs = resumedAt - entry.scheduledAt;
        this.#playSafely(context, entry.play, elapsedMs);
      }
    }
  }

  /** 효과음 하나의 합성 오류가 다른 효과음이나 게임 진행을 막지 않게 합니다. */
  #playSafely(context: AudioContext, play: PlayCue, elapsedMs: number): void {
    const previousEpoch = this.#activeEpoch;
    this.#activeEpoch = this.#epoch;
    try {
      play(context, context.currentTime, elapsedMs);
    } catch {
      // 오디오 오류가 발생해도 게임은 계속 진행해야 합니다.
    } finally {
      this.#activeEpoch = previousEpoch;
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
    if (!this.#canPlay(context) || this.#activeEpoch !== this.#epoch) {
      return;
    }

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
