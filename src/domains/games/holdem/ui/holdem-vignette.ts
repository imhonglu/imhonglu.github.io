// cspell:words allin
import { HOLDEM_PACING_PROFILES, type HoldemSpeed } from "../constants/pacing.ts";
import type { SeatTableView } from "../types/game.ts";
import { createElement } from "./create-element.ts";
import { describeTableTransition, type TableTransition } from "./describe-table-transition.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";
import { isReducedMotion } from "./is-reduced-motion.ts";
import { isViewerTurn } from "./is-viewer-turn.ts";

/** 외곽 비네트의 수명과 정산 시각을 계산할 시계를 지정합니다. */
export interface HoldemVignetteOptions {
  /** 중단하면 애니메이션 종료·취소 리스너를 해제합니다. */
  readonly signal: AbortSignal;
  /**
   * 현재 시각을 밀리초로 반환합니다.
   *
   * @defaultValue `Date.now`
   */
  readonly now?: () => number;
}

/** 테이블 상태와 비네트를 가리는 오버레이의 표시 여부입니다. */
export interface HoldemVignetteSyncInput {
  readonly view: SeatTableView | null;
  /** 기존 정산 시점에 맞춰 현재 상태를 복원할 때는 `null`을 전달합니다. */
  readonly transition: TableTransition | null;
  readonly speed: HoldemSpeed;
  readonly isObscured: boolean;
}

const vignetteBase = `holdem-vignette pointer-events-none fixed inset-0 z-10 transition-opacity duration-(--duration-slow) ease-out motion-reduce:transition-none ${holdemSurfaces.hideInLobby}`;

/** 화면 외곽에 표시하는 상태별 색과 정지 상태의 불투명도, 한 번만 재생하는 연출입니다. */
const vignetteStyles = {
  turn: {
    tint: "var(--caution) 18%",
    opacity: "opacity-55",
    animationName: "holdem-vignette-turn",
    animation: "motion-safe:animate-[holdem-vignette-turn_550ms_var(--ease-out)_both]",
  },
  "all-in": {
    tint: "var(--danger) 22%",
    opacity: "opacity-0",
    animationName: "holdem-vignette-allin",
    animation: "motion-safe:animate-[holdem-vignette-allin_340ms_var(--ease-out)_both]",
  },
  win: {
    tint: "var(--positive) 20%",
    opacity: "opacity-35",
    animationName: "holdem-vignette-win",
    animation:
      "motion-safe:animate-[holdem-vignette-win_700ms_var(--ease-out)_var(--settle-delay,0ms)_both]",
  },
  "match-win": {
    tint: "var(--positive) 26%",
    opacity: "opacity-45",
    animationName: "holdem-vignette-match-win",
    animation:
      "motion-safe:animate-[holdem-vignette-match-win_900ms_var(--ease-out)_var(--settle-delay,0ms)_both]",
  },
  loss: {
    tint: "var(--danger) 22%",
    opacity: "opacity-0",
    animationName: "holdem-vignette-loss",
    animation:
      "motion-safe:animate-[holdem-vignette-loss_380ms_var(--ease-out)_var(--settle-delay,0ms)_both]",
  },
} as const;

/** 화면 외곽 비네트로 알리는 상태입니다. */
type VignetteState = keyof typeof vignetteStyles;

/** 이전 연출의 취소 이벤트가 도착했을 때 같은 이름의 새 연출이 진행 중인지 확인합니다. */
function hasRunningAnimation(node: HTMLElement, animationName: string) {
  const animations = node.getAnimations?.() ?? [];

  return animations.some((animation) => {
    const playState: string = animation.playState;

    return (
      "animationName" in animation &&
      animation.animationName === animationName &&
      (playState === "running" || playState === "pending")
    );
  });
}

/** 차례와 올인, 정산 결과를 화면 가장자리에 표시합니다. */
export class HoldemVignette {
  /** 테이블 변형의 영향을 받지 않도록 앱 루트의 첫 자식으로 배치합니다. */
  readonly element: HTMLElement = createElement(
    "div",
    `${vignetteBase} opacity-0`,
    "",
    "viewport-vignette",
  );
  readonly #now: () => number;
  #animatedState: VignetteState | null = null;
  #settleAtMs: number | null = null;
  #restoreInput: HoldemVignetteSyncInput | null = null;

  /**
   * 비네트를 만들고 애니메이션 종료·취소 이벤트를 구독합니다.
   *
   * @remarks
   * 호출자가 `signal`을 중단하면 두 이벤트의 구독을 해제합니다.
   * 정산 예정 시각을 계산하는 밀리초 단위 시계 `now`의 기본값은 `Date.now`입니다.
   */
  constructor({ signal, now = Date.now }: HoldemVignetteOptions) {
    this.#now = now;
    this.element.setAttribute("aria-hidden", "true");
    const settle = (event: Event) => this.#settleVignette(event);
    this.element.addEventListener("animationend", settle, { signal });
    this.element.addEventListener("animationcancel", settle, { signal });
  }

  /** 비네트를 표시 중인지 나타냅니다. 연출 시작을 기다리는 비네트도 표시 중으로 봅니다. */
  get isVisible(): boolean {
    return this.element.dataset.vignette !== undefined;
  }

  /** 오버레이가 열린 동안에도 정산 예정 시각을 유지하고 현재 핸드에 맞는 비네트를 표시합니다. */
  sync({ view, transition, speed, isObscured }: HoldemVignetteSyncInput): void {
    if (view === null) {
      this.reset();
      return;
    }

    this.#restoreInput = { view, transition: null, speed, isObscured };

    // 오버레이가 테이블을 가린 동안에도 카드 공개는 계속됩니다.
    if (view.result === null) {
      this.#settleAtMs = null;
    } else if (transition?.isSettledNow) {
      this.#settleAtMs =
        transition.settlementDelayMs > 0 ? this.#now() + transition.settlementDelayMs : null;
    }

    if (isObscured) {
      this.clear();
      return;
    }

    if (view.result !== null) {
      const { viewerOutcome } =
        transition ?? describeTableTransition(null, view, HOLDEM_PACING_PROFILES[speed]);
      const remainingDelayMs =
        transition === null && this.#settleAtMs !== null
          ? Math.max(0, this.#settleAtMs - this.#now())
          : 0;
      const settlementDelayMs = transition?.settlementDelayMs ?? remainingDelayMs;
      const isAnimated = transition === null ? remainingDelayMs > 0 : transition.isSettledNow;

      if (viewerOutcome === "match-won") {
        this.#showVignette("match-win", isAnimated, settlementDelayMs);
      } else if (viewerOutcome === "won") {
        this.#showVignette("win", isAnimated, settlementDelayMs);
      } else if (
        isAnimated &&
        (viewerOutcome === "lost" || viewerOutcome === "eliminated") &&
        !isReducedMotion()
      ) {
        this.#showVignette("loss", true, settlementDelayMs);
      } else {
        this.clear();
      }

      return;
    }

    if (transition?.latestAction?.action.type === "all-in" && !isReducedMotion()) {
      this.#showVignette("all-in", true);
    } else if (isViewerTurn(view)) {
      this.#showVignette("turn", transition?.isViewerTurnStart ?? false);
    } else {
      this.clear();
    }
  }

  /** 상태별 비네트를 표시하고, 같은 상태가 이어져도 연출은 처음부터 재생합니다. */
  #showVignette(state: VignetteState, isAnimated: boolean, settlementDelayMs = 0) {
    const { tint, opacity, animation } = vignetteStyles[state];
    const node = this.element;
    this.#animatedState = isAnimated ? state : null;
    node.dataset.vignette = state;
    node.style.background = `radial-gradient(ellipse at center, transparent 58%, color-mix(in srgb, ${tint}, transparent) 100%)`;
    // 정산을 기다리는 동안 불투명도 전환이 먼저 실행되어 승패가 드러나지 않게 합니다.
    node.style.transition = isAnimated ? "none" : "";
    node.className = `${vignetteBase} ${opacity}`;

    if (isAnimated && settlementDelayMs > 0) {
      node.style.setProperty("--settle-delay", `${settlementDelayMs}ms`);
    } else {
      node.style.removeProperty("--settle-delay");
    }

    if (isAnimated) {
      node.getBoundingClientRect();
      node.classList.add(animation);
    }
  }

  /** 올인·패배 연출이 끝나거나 취소되면 현재 차례에 맞춰 비네트를 복원합니다. */
  #settleVignette(event: Event) {
    const state = this.#animatedState;
    if (event.target !== this.element || state === null) {
      return;
    }

    const { animationName } = vignetteStyles[state];
    if (
      typeof AnimationEvent !== "undefined" &&
      event instanceof AnimationEvent &&
      event.animationName !== "" &&
      event.animationName !== animationName
    ) {
      return;
    }

    if (event.type === "animationcancel" && hasRunningAnimation(this.element, animationName)) {
      return;
    }

    this.#animatedState = null;
    if (state === "win" || state === "match-win" || state === "loss") {
      this.#settleAtMs = null;
    }

    if ((state === "all-in" || state === "loss") && this.#restoreInput) {
      this.sync(this.#restoreInput);
    }
  }

  /**
   * 진행 중인 연출을 멈추고 비네트를 즉시 숨깁니다.
   *
   * @remarks
   * 오버레이를 닫을 때 비네트를 복원할 수 있도록 정산 예정 시각과 복원 입력을 보존합니다.
   */
  clear(): void {
    this.#animatedState = null;
    const node = this.element;
    delete node.dataset.vignette;
    node.style.background = "";
    node.style.transition = "";
    node.style.removeProperty("--settle-delay");
    node.className = `${vignetteBase} opacity-0`;
  }

  /** 정산 예정 시각과 복원 입력을 지우고 비네트를 즉시 숨깁니다. */
  reset(): void {
    this.#settleAtMs = null;
    this.#restoreInput = null;
    this.clear();
  }
}
