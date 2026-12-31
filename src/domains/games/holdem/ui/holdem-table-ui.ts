import { HoldemSoundEngine, type HoldemSoundPlayer } from "../audio/holdem-sound-engine.ts";
import { HOLDEM_HAND_EXAMPLES } from "../constants/holdem-hand-examples.ts";
import { HOLDEM_PACING_PROFILES, type HoldemSpeed } from "../constants/pacing.ts";
import { analyzeHandHint } from "../engine/analyze-hand-hint.ts";
import type { LegalActions, SeatTableView } from "../types/game.ts";
import type { HandHint } from "../types/hand-hint.ts";
import { createElement } from "./create-element.ts";
import { describeHandResult } from "./describe-hand-result.ts";
import { describeTableTransition } from "./describe-table-transition.ts";
import { getHoldemLabels, type HoldemLabels } from "./get-holdem-labels.ts";
import {
  HoldemActionDock,
  type HoldemActionDockCallbacks,
  type HoldemActionDockRenderOptions,
} from "./holdem-action-dock.ts";
import { HoldemBoard } from "./holdem-board.ts";
import { HoldemRail } from "./holdem-rail.ts";
import { HoldemRulesDialog } from "./holdem-rules-dialog.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";
import { HoldemTermTooltip, type HoldemTooltipContent } from "./holdem-term-tooltip.ts";
import {
  HoldemToolbar,
  type HoldemToolbarCallbacks,
  type HoldemToolbarPreferences,
} from "./holdem-toolbar.ts";
import { HoldemVignette } from "./holdem-vignette.ts";
import { isReducedMotion } from "./is-reduced-motion.ts";
import { playTableTransition } from "./play-table-transition.ts";

import "./holdem.css";

/** 매치 컨트롤러에 플레이어의 선택과 설정 변경을 알리는 콜백입니다. */
export interface HoldemTableUiCallbacks extends HoldemToolbarCallbacks, HoldemActionDockCallbacks {}

/** 테이블의 초기 설정, 효과음 재생기, 컨트롤러 콜백을 지정합니다. */
export interface HoldemTableUiOptions extends HoldemToolbarPreferences {
  /** @defaultValue `"en"` */
  readonly locale?: string;
  /** 테이블을 닫으면 예약된 효과음을 취소합니다. 직접 전달한 재생기는 호출자가 정리합니다. */
  readonly sound?: HoldemSoundPlayer;
  /** 플레이어의 선택과 설정 변경을 전달받습니다. */
  readonly callbacks: HoldemTableUiCallbacks;
}

/** 현재 화면에서 허용할 동작과 표시할 상태 메시지를 지정합니다. */
export interface HoldemTableRenderOptions extends HoldemActionDockRenderOptions {
  /** @defaultValue 현재 테이블 상태에 따른 안내 문구 */
  readonly statusMessage?: string | null;
  /** 핸드 정보가 이전과 같아도 새 핸드로 간주합니다. 기본값은 `false`입니다. */
  readonly isNewHandForced?: boolean;
  /** 전환 애니메이션과 효과음은 기본적으로 켜져 있습니다. */
  readonly isTransitionEnabled?: boolean;
}

/** 상속받은 속성을 제외하고 용어 사전에 직접 등록된 키만 허용합니다. */
function hasOwnKey<T extends object>(record: T, key: string): key is keyof T & string {
  return Object.hasOwn(record, key);
}

/** 플레이어에게 공개된 테이블을 표시하고 차례가 바뀌어도 모드별 컨트롤과 대기실을 유지합니다. */
export class HoldemTableUi {
  readonly #lifetime = new AbortController();
  readonly #rules: HoldemRulesDialog;
  readonly #toolbar: HoldemToolbar;
  readonly #board = new HoldemBoard();
  #labels: HoldemLabels;
  readonly #sound: HoldemSoundPlayer;
  readonly #isSoundOwner: boolean;
  #lastHint: HandHint | null = null;
  #lastRender: {
    readonly locale: HoldemLabels["locale"];
    readonly view: SeatTableView;
    readonly legalActions: LegalActions;
    readonly options: HoldemTableRenderOptions;
  } | null = null;
  readonly #root = createElement(
    "div",
    [
      "holdem-app group/app mx-auto flex min-h-[calc(100dvh-var(--app-bar-height))] w-full max-w-352 min-w-0 flex-col gap-2",
      "bg-canvas px-[clamp(0.75rem,2vw,1.25rem)] py-2",
      "text-sm leading-snug tracking-normal wrap-anywhere text-ink tabular-nums [&_*:not(button)]:min-w-0",
      "max-sm:p-2",
    ].join(" "),
    "",
    "app",
  );
  readonly #main: HTMLElement;
  readonly #rail: HoldemRail;
  readonly #vignette: HoldemVignette;
  readonly #dock: HoldemActionDock;
  readonly #overlay = createElement(
    "div",
    `holdem-overlay ${holdemSurfaces.frame} absolute inset-0 z-1 grid grid-cols-1 place-items-center overflow-auto bg-ink/35 p-3 backdrop-blur-xs empty:hidden *:max-w-full motion-safe:animate-[holdem-overlay-in_var(--duration-slow)_var(--ease-out)]`,
    "",
    "overlay",
  );
  readonly #termTooltip: HoldemTermTooltip;
  readonly #overlayObserver: MutationObserver;

  /**
   * 테이블을 화면에 연결하고 `dispose`를 호출할 때까지 단축키를 활성화합니다.
   *
   * @throws 연결에 실패하면 자원을 정리한 뒤 원래 오류를 동기적으로 던집니다.
   * @throws `AggregateError` 정리도 실패하면 연결 오류와 모든 정리 오류를 발생 순서대로 담아 던집니다.
   */
  constructor(container: HTMLElement, options: HoldemTableUiOptions) {
    const { callbacks, sound } = options;
    this.#labels = getHoldemLabels(options.locale);
    const { signal } = this.#lifetime;

    this.#isSoundOwner = sound === undefined;
    this.#sound = sound ?? new HoldemSoundEngine();
    try {
      const unlock = () => this.#trySound(() => this.#sound.unlock());
      this.#root.addEventListener("pointerdown", unlock, { signal, capture: true, passive: true });
      this.#root.addEventListener("keydown", unlock, { signal, capture: true, passive: true });
      this.#rules = new HoldemRulesDialog({
        labels: this.#labels,
        onOpen: () => {
          this.#toolbar.closeSettings();
          this.#termTooltip.hide();
          this.#vignette.clear();
        },
      });
      this.#toolbar = new HoldemToolbar({
        labels: this.#labels,
        signal,
        rules: this.#rules,
        callbacks,
        preferences: options,
        playClick: this.#playClick,
        applySpeed: (speed) => {
          this.#root.dataset.speed = speed;
        },
        readMuted: () => this.#trySound(() => this.#sound.isMuted()),
        applyMuted: (isMuted) => this.#trySound(() => this.#sound.setMuted(isMuted)),
        refreshHint: () => this.#renderSnapshot(),
        refreshTracker: () => {
          this.#rail.renderTracker(this.#lastHint, this.#toolbar.isTrackerVisible, this.#labels);
          this.#termTooltip.sync();
        },
      });
      // 대기실이 테이블을 덮을 때는 대기실 내용에 맞춰 높이가 늘어나야 합니다.
      const stage = createElement(
        "div",
        [
          "holdem-stage relative grid flex-1 grid-cols-[minmax(0,1fr)_18rem] gap-3 max-lg:grid-cols-1 max-sm:gap-2.5",
          "has-[.holdem-overlay:not(:empty)]:grid-cols-1",
          "has-[.holdem-overlay:not(:empty)]:*:relative has-[.holdem-overlay:not(:empty)]:*:[grid-area:1/1]",
        ].join(" "),
      );
      this.#main = createElement("div", "holdem-main flex min-w-0 flex-col gap-2.5 max-sm:gap-2");
      this.#dock = new HoldemActionDock({
        toolbar: this.#toolbar,
        callbacks,
        playClick: this.#playClick,
      });
      this.#main.append(this.#board.element, this.#dock.element);

      this.#rail = new HoldemRail({
        labels: this.#labels,
        signal,
        isTrackerVisible: this.#toolbar.isTrackerVisible,
      });
      stage.append(this.#main, this.#rail.element, this.#overlay);
      const { element, shortcutHelp } = this.#toolbar;
      this.#vignette = new HoldemVignette({ signal });
      // 올인 연출의 transform이 fixed 기준을 바꾸지 않도록 테이블 밖의 루트에 직접 둡니다.
      this.#root.append(this.#vignette.element, element, stage, shortcutHelp, this.#rules.backdrop);
      this.#applyStaticLabels();
      this.#termTooltip = new HoldemTermTooltip({
        root: this.#root,
        resolve: (key) => this.#resolveTerm(key),
      });
      // 대기실은 테이블 갱신과 무관하게 열리거나 닫힐 수 있습니다.
      this.#overlayObserver = new MutationObserver(() => this.#syncOverlayVisibility());
      this.#overlayObserver.observe(this.#overlay, { childList: true });
      // 규칙 모달을 닫으면 가려 둔 현재 상태의 비네트를 다시 표시합니다.
      this.#overlayObserver.observe(this.#rules.backdrop, { childList: true });
      container.append(this.#root);
      this.#syncOverlayVisibility();
      this.#toolbar.bindShortcuts(this.#root, this.#overlay);
    } catch (error) {
      const errors = this.#disposeResources();
      if (errors.length > 0) {
        throw new AggregateError([error, ...errors], "Failed to initialize Hold'em table.");
      }
      throw error;
    }
  }

  /**
   * 현재 핸드와 베팅 입력을 유지하면서 테이블과 열린 도움말의 언어를 바꿉니다.
   *
   * @param overrides - 대기 안내와 테이블 상태 문구를 지정합니다. 생략한 문구는 유지하고 `null`이면 기본 안내로 돌아갑니다.
   */
  setLocale(
    locale: string,
    overrides: Pick<HoldemTableRenderOptions, "waitingMessage" | "statusMessage"> = {},
  ): void {
    const nextLabels = getHoldemLabels(locale);
    const resolvedOverrides: Partial<Record<keyof typeof overrides, string | null>> = {};
    let hasNewMessage = false;
    for (const key of ["waitingMessage", "statusMessage"] as const) {
      if (Object.hasOwn(overrides, key)) {
        resolvedOverrides[key] = overrides[key];
        hasNewMessage ||= resolvedOverrides[key] !== this.#lastRender?.options[key];
      }
    }

    if (
      this.#lifetime.signal.aborted ||
      (nextLabels.locale === this.#labels.locale && !hasNewMessage)
    ) {
      return;
    }

    this.#labels = nextLabels;
    this.#toolbar.setLocale(nextLabels);
    this.#applyStaticLabels();

    const snapshot = this.#dock.captureLocaleSnapshot();
    this.#renderSnapshot(resolvedOverrides);
    this.#dock.restoreLocaleSnapshot(snapshot);
    this.#termTooltip.refresh();
  }

  /** 핸드가 시작되기 전에도 보이는 문구와 접근성 이름을 현재 언어로 맞춥니다. */
  #applyStaticLabels() {
    const labels = this.#labels;
    this.#root.lang = labels.locale;
    this.#board.setLocale(labels);
    this.#rail.setLocale(labels);
  }

  /** 컨트롤러에 변경을 알리지 않고 다음 전환부터 적용할 속도를 설정합니다. */
  setSpeed(speed: HoldemSpeed): void {
    this.#toolbar.setSpeed(speed);
  }

  /** 컨트롤러에 변경을 알리지 않고 음소거 상태와 버튼 표시를 맞춥니다. */
  setMuted(isMuted: boolean): void {
    this.#toolbar.setMuted(isMuted);
  }

  /** 핸드 연출을 반복하지 않고 내 카드 강조 표시와 족보 배지를 켜거나 끕니다. */
  setHintEnabled(isHintEnabled: boolean): void {
    this.#toolbar.setHintEnabled(isHintEnabled);
  }

  /** 표시 설정이 바뀌면 마지막 핸드를 연출 없이 다시 그립니다. */
  #renderSnapshot(overrides?: Pick<HoldemTableRenderOptions, "waitingMessage" | "statusMessage">) {
    if (this.#lastRender) {
      const { view, legalActions, options } = this.#lastRender;
      this.render(view, legalActions, {
        ...options,
        ...overrides,
        isNewHandForced: false,
        isTransitionEnabled: false,
      });
    }
  }

  /** 테이블의 나머지 부분은 그대로 두고 최신 분석 결과를 표시하거나 숨깁니다. */
  setTrackerVisible(isTrackerVisible: boolean): void {
    this.#toolbar.setTrackerVisible(isTrackerVisible);
  }

  /** 음소거 설정을 유지하면서 예약된 효과음을 취소합니다. */
  cancelPendingAudio(): void {
    this.#trySound(() => this.#sound.cancelPending());
  }

  /** 차례가 바뀌어도 유지되는 모드별 툴바 영역을 반환합니다. */
  getToolbarExtraSlot(): HTMLElement {
    return this.#toolbar.getExtraSlot();
  }

  /** 대기실을 표시할 영역을 반환합니다. 자식 요소가 있는 동안 테이블 조작을 차단합니다. */
  getStageOverlaySlot(): HTMLElement {
    return this.#overlay;
  }

  /** 규칙 모달이 열려 있는지 반환합니다. */
  isRulesDialogOpen(): boolean {
    return this.#rules.isOpen();
  }

  /**
   * 현재 플레이어가 볼 수 있는 카드와 선택할 수 있는 액션을 표시합니다.
   *
   * @remarks
   * 같은 핸드의 정산 결과를 다시 받으면 진행 중인 카드 공개와 효과음을 유지합니다.
   * `isTransitionEnabled`가 `false`이면 예약된 효과음을 취소하고 최종 상태를 바로 표시합니다.
   */
  render(
    view: SeatTableView,
    legalActions: LegalActions,
    options: HoldemTableRenderOptions = {},
  ): void {
    if (this.#lifetime.signal.aborted) {
      return;
    }

    const labels = this.#labels;
    const lastRender = this.#lastRender;
    const previous = lastRender?.view ?? null;
    const profile = HOLDEM_PACING_PROFILES[this.#toolbar.speed];
    const { isTransitionEnabled = true, isNewHandForced = false } = options;
    const isSamePosition =
      !isNewHandForced &&
      previous !== null &&
      previous.handNumber === view.handNumber &&
      previous.viewerSeatId === view.viewerSeatId &&
      previous.log.length === view.log.length &&
      previous.pot === view.pot;
    const description = describeHandResult(view, labels);
    const isSameSettlement =
      isSamePosition &&
      isTransitionEnabled &&
      previous.result !== null &&
      description !== null &&
      previous.communityCards.length === view.communityCards.length;
    const transition =
      !isTransitionEnabled || isSameSettlement
        ? null
        : describeTableTransition(previous, view, profile, {
            isNewHandForced,
            isReducedMotion: isReducedMotion(),
          });

    if (!isTransitionEnabled || transition?.isNewHand) {
      this.cancelPendingAudio();
    }

    const isLocaleRefresh = lastRender !== null && lastRender.locale !== labels.locale;
    this.#lastRender = { view, legalActions, options, locale: labels.locale };

    this.#toolbar.updateState(view, options);
    this.#dock.syncState(view);

    // 같은 정산을 다시 받으면 카드 공개와 함께 재생 중인 비네트를 유지합니다.
    if (!isSameSettlement || previous.matchWinnerId !== view.matchWinnerId) {
      if (!isTransitionEnabled && view.result !== null) {
        // 오버레이를 닫아도 취소한 정산 지연이 다시 적용되지 않도록 합니다.
        this.#vignette.reset();
      }

      this.#vignette.sync({
        view,
        transition,
        speed: this.#toolbar.speed,
        isObscured: this.#overlay.childElementCount > 0 || this.#rules.isOpen(),
      });
    }

    // 이전 차례의 포커스가 새 액션으로 이어지지 않도록 도크 내부의 복원은 도크에 맡깁니다.
    const activeFocusKey = this.#dock.element.contains(document.activeElement)
      ? undefined
      : this.#root.querySelector<HTMLElement>(":focus[data-focus-key]")?.dataset.focusKey;

    const viewerSeat = view.seats.find(({ id }) => id === view.viewerSeatId);

    let hasSeatChanges = false;
    if (isSameSettlement) {
      hasSeatChanges = this.#board.refreshSettledSeats(previous, view, labels);
      this.#board.setStatus(options.statusMessage ?? description.status);
    } else {
      const hint = analyzeHandHint(viewerSeat?.holeCards ?? null, view.communityCards, {
        hasFolded: viewerSeat?.hasFolded,
      });
      this.#lastHint = hint;
      this.#rail.renderTracker(hint, this.#toolbar.isTrackerVisible, labels);
      this.#board.render(view, previous, transition, labels, {
        hint: this.#toolbar.isHintEnabled ? hint : null,
        statusMessage: options.statusMessage ?? description?.status,
      });
      this.#rail.renderHistory(view, labels, transition?.latestAction != null);
    }

    this.#dock.render({
      view,
      viewerSeat,
      legalActions,
      labels,
      options,
      previousAtSamePosition: isSamePosition ? lastRender : null,
      settlement: description
        ? {
            summary: description.summary,
            delayMs: transition?.settlementDelayMs ?? 0,
            isSameSettlement,
            hasSeatChanges,
          }
        : null,
    });

    // 언어만 바꿀 때는 기존 용어를 닫지 않고 setLocale에서 새 요소에 설명을 연결합니다.
    if (!isLocaleRefresh) {
      this.#termTooltip.sync();
    }

    if (activeFocusKey && !this.#root.contains(document.activeElement)) {
      this.#root
        .querySelector<HTMLElement>(`[data-focus-key="${activeFocusKey}"]`)
        ?.focus({ preventScroll: true });
    }

    if (previous && transition) {
      this.#trySound(() => playTableTransition(this.#sound, transition, profile.cardStaggerMs));
    }
  }

  /** 테이블과 입력을 정리하고 예약음을 취소합니다. 직접 만든 재생기만 해제합니다. */
  dispose(): void {
    if (this.#lifetime.signal.aborted) {
      return;
    }

    const errors = this.#disposeResources();

    if (errors.length === 1) {
      throw errors[0];
    }

    if (errors.length > 1) {
      throw new AggregateError(errors, "Failed to dispose Hold'em table.");
    }
  }

  /** 초기화 도중 확보한 자원까지 각각 정리하고 발생한 오류를 순서대로 반환합니다. */
  #disposeResources() {
    const errors: unknown[] = [];
    const cleanup = (step: () => void) => {
      try {
        step();
      } catch (error) {
        errors.push(error);
      }
    };

    cleanup(() => this.#dock?.dispose());
    cleanup(() => this.#lifetime.abort());
    cleanup(() => this.#overlayObserver?.disconnect());
    cleanup(() => this.#termTooltip?.dispose());
    cleanup(() => this.#rules?.dispose());
    cleanup(() => this.#vignette?.reset());

    if (this.#isSoundOwner) {
      cleanup(() => this.#sound.dispose());
    } else {
      cleanup(() => this.#sound.cancelPending());
    }

    cleanup(() => this.#root.remove());
    // remove()가 실패해도 같은 컨테이너의 다른 요소는 그대로 둡니다.
    cleanup(() => this.#root.parentNode?.removeChild(this.#root));
    this.#lastRender = null;
    this.#lastHint = null;

    return errors;
  }

  /** 대기실이 열린 동안 가려진 테이블과 사이드 레일을 키보드 탐색에서 제외합니다. */
  #syncOverlayVisibility() {
    const hasOverlay = this.#overlay.childElementCount > 0;
    this.#main.inert = hasOverlay;
    this.#rail.element.inert = hasOverlay;

    if (hasOverlay) {
      this.#toolbar.closeSettings();
      this.#termTooltip.hide();
    }

    // 오버레이가 닫히는 사이에 새로 시작한 연출은 끊지 않습니다.
    if (hasOverlay || !this.#vignette.isVisible) {
      this.#vignette.sync({
        view: this.#lastRender?.view ?? null,
        transition: null,
        speed: this.#toolbar.speed,
        isObscured: hasOverlay || this.#rules.isOpen(),
      });
    }
  }

  /** 테이블에서 확인할 수 있는 용어의 설명과 족보별 예시를 반환합니다. */
  #resolveTerm(key: string): HoldemTooltipContent | null {
    const { terms } = this.#labels;

    if (this.#rules.isOpen() || this.#overlay.childElementCount > 0 || !hasOwnKey(terms, key)) {
      return null;
    }

    const entry = terms[key];
    const example = HOLDEM_HAND_EXAMPLES.find(({ category }) => key === `category:${category}`);

    return example ? { ...entry, example } : entry;
  }

  /** 효과음 재생에 실패해도 입력 처리와 세션 갱신을 계속합니다. */
  #trySound<T>(action: () => T): T | undefined {
    try {
      return action();
    } catch {
      return undefined;
    }
  }

  readonly #playClick = () => {
    this.#trySound(() => this.#sound.unlock());
    this.#trySound(() => this.#sound.playUiClick());
  };
}
