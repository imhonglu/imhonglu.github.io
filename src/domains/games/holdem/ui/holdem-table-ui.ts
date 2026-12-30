// cspell:words allin preflop
import { HoldemSoundEngine, type HoldemSoundPlayer } from "../audio/holdem-sound-engine.ts";
import { HOLDEM_HAND_EXAMPLES } from "../constants/holdem-hand-examples.ts";
import { HOLDEM_PACING_PROFILES, type HoldemSpeed } from "../constants/pacing.ts";
import { analyzeHandHint } from "../engine/analyze-hand-hint.ts";
import type { LegalActions, PlayerAction, PublicSeatView, SeatTableView } from "../types/game.ts";
import type { HandHint } from "../types/hand-hint.ts";
import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import { describeHandResult } from "./describe-hand-result.ts";
import { describeTableTransition, type TableTransition } from "./describe-table-transition.ts";
import { formatHandSummary } from "./format-hand-summary.ts";
import { getHoldemLabels, type HoldemLabels } from "./get-holdem-labels.ts";
import { HoldemBoard } from "./holdem-board.ts";
import { holdemButtons } from "./holdem-buttons.ts";
import { HoldemRulesDialog } from "./holdem-rules-dialog.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";
import { HoldemTermTooltip, type HoldemTooltipContent } from "./holdem-term-tooltip.ts";
import {
  HoldemToolbar,
  type HoldemToolbarCallbacks,
  type HoldemToolbarPreferences,
  type HoldemToolbarPermissions,
} from "./holdem-toolbar.ts";
import { holdemTypography } from "./holdem-typography.ts";
import { playTableTransition } from "./play-table-transition.ts";
import { renderActionHistory } from "./render-action-history.ts";
import { renderActions } from "./render-actions.ts";
import { renderDeckTracker } from "./render-deck-tracker.ts";

import "./holdem.css";

/** 매치 컨트롤러에 플레이어의 선택과 설정 변경을 알리는 콜백입니다. */
export interface HoldemTableUiCallbacks extends HoldemToolbarCallbacks {
  /** 현재 차례인 플레이어의 액션을 제출합니다. */
  readonly onAction: (action: PlayerAction) => void;
  /** 정산이 끝난 뒤 다음 핸드를 요청합니다. */
  readonly onNextHand: () => void;
  /** 탈락하거나 매치가 끝난 뒤 재경기를 요청합니다. 생략하면 `onNewMatch`를 호출합니다. */
  readonly onRematch?: () => void;
  /** 매치가 끝난 뒤 멀티플레이 방장이 대기실로 돌아갑니다. */
  readonly onReturnToLobby?: () => void;
}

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
export interface HoldemTableRenderOptions extends HoldemToolbarPermissions {
  /** @defaultValue `true` */
  readonly canAdvanceHand?: boolean;
  /** @defaultValue `canStartNewMatch`의 값 */
  readonly canRematch?: boolean;
  /** @defaultValue `false` */
  readonly canReturnToLobby?: boolean;
  /** 차례를 기다리는 동안 하단에 표시할 안내 문구입니다. */
  readonly waitingMessage?: string | null;
  /** @defaultValue 현재 테이블 상태에 따른 안내 문구 */
  readonly statusMessage?: string | null;
  /** 핸드 정보가 이전과 같아도 새 핸드로 간주합니다. 기본값은 `false`입니다. */
  readonly isNewHandForced?: boolean;
  /** 전환 애니메이션과 효과음은 기본적으로 켜져 있습니다. */
  readonly isTransitionEnabled?: boolean;
}

const primary = `${holdemButtons.primary} flex-1`;
const secondary = `${holdemButtons.secondary} flex-1`;
const dockStatus = "holdem-dock-status text-center text-sm leading-snug text-ink-muted";

const vignetteBase = `holdem-vignette pointer-events-none fixed inset-0 z-10 transition-opacity duration-(--duration-slow) ease-out motion-reduce:transition-none ${holdemSurfaces.hideInLobby}`;

/** 화면 외곽에 표시하는 상태별 색과 정지 상태의 불투명도, 한 번만 재생하는 연출입니다. */
const vignetteStyles = {
  turn: {
    tint: "var(--caution) 18%",
    opacity: "opacity-55",
    animation: "motion-safe:animate-[holdem-vignette-turn_550ms_var(--ease-out)_both]",
  },
  "all-in": {
    tint: "var(--danger) 22%",
    opacity: "opacity-0",
    animation: "motion-safe:animate-[holdem-vignette-allin_340ms_var(--ease-out)_both]",
  },
  win: {
    tint: "var(--positive) 20%",
    opacity: "opacity-35",
    animation:
      "motion-safe:animate-[holdem-vignette-win_700ms_var(--ease-out)_var(--settle-delay,0ms)_both]",
  },
  "match-win": {
    tint: "var(--positive) 26%",
    opacity: "opacity-45",
    animation:
      "motion-safe:animate-[holdem-vignette-match-win_900ms_var(--ease-out)_var(--settle-delay,0ms)_both]",
  },
  loss: {
    tint: "var(--danger) 22%",
    opacity: "opacity-0",
    animation:
      "motion-safe:animate-[holdem-vignette-loss_380ms_var(--ease-out)_var(--settle-delay,0ms)_both]",
  },
} as const;

/** 화면 외곽 비네트로 알리는 상태입니다. */
type VignetteState = keyof typeof vignetteStyles;

function isReducedMotion() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function isViewerTurn({ result, viewerSeatId, actingSeatId }: SeatTableView) {
  return result === null && viewerSeatId !== null && actingSeatId === viewerSeatId;
}

/** 모바일 화면에서 한 번에 하나만 펼칠 수 있는 보조 패널입니다. */
type MobilePanel = "tracker" | "log";

let nextMobileRailId = 0;

/** 접힌 트래커에 아웃 수와 확률을 요약하고, 아웃이 없으면 현재 패를 표시합니다. */
function describeTrackerSummary(hint: HandHint, labels: HoldemLabels) {
  const draw = hint.draws[0];

  if (!draw) {
    return formatHandSummary(hint, labels);
  }

  // 프리플롭 힌트는 전체 아웃을 집계하지 않으므로 첫 드로우의 값을 씁니다.
  const isPreflop = hint.street === "preflop";
  const count = isPreflop ? draw.outs.length : hint.totalUniqueOuts;
  const probability = isPreflop ? draw.probability : hint.totalImproveProbability;

  return `${count} ${labels.hint.outsLabel} ${(probability * 100).toFixed(0)}%`;
}

function waitingStatus(message: string) {
  return createElement("p", dockStatus, message, "dock-status");
}

/** 상속받은 속성을 제외하고 용어 사전에 직접 등록된 키만 허용합니다. */
function hasOwnKey<T extends object>(record: T, key: string): key is keyof T & string {
  return Object.hasOwn(record, key);
}

/** 같은 차례라도 베팅 범위나 선택할 수 있는 액션이 바뀌면 기존 버튼을 폐기합니다. */
function hasSameActions(previous: LegalActions, current: LegalActions) {
  return (
    previous.canFold === current.canFold &&
    previous.canCheck === current.canCheck &&
    previous.callAmount === current.callAmount &&
    previous.canBet === current.canBet &&
    previous.canRaise === current.canRaise &&
    previous.minBetTo === current.minBetTo &&
    previous.maxBetTo === current.maxBetTo &&
    previous.canAllIn === current.canAllIn
  );
}

/** 플레이어에게 공개된 테이블을 표시하고 차례가 바뀌어도 모드별 컨트롤과 대기실을 유지합니다. */
export class HoldemTableUi {
  readonly #lifetime = new AbortController();
  #turn = new AbortController();
  readonly #rules: HoldemRulesDialog;
  readonly #toolbar: HoldemToolbar;
  readonly #board = new HoldemBoard();
  #labels: HoldemLabels;
  readonly #callbacks: HoldemTableUiCallbacks;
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
  readonly #rail: HTMLElement;
  // 올인 연출의 transform이 fixed 기준을 바꾸지 않도록 테이블 밖의 루트에 직접 둡니다.
  readonly #vignette = createElement("div", `${vignetteBase} opacity-0`, "", "viewport-vignette");
  #vignetteSettleAtMs: number | null = null;
  readonly #dock = createElement(
    "div",
    [
      `holdem-action-dock ${holdemSurfaces.elevated} ${holdemSurfaces.hideInLobby} shrink-0 px-4 py-2`,
      "max-sm:sticky max-sm:bottom-0 max-sm:z-[5] max-sm:p-2.5 max-sm:shadow-modal",
      "[&.holdem-action-dock--active]:border-caution [&.holdem-action-dock--active]:ring-2 [&.holdem-action-dock--active]:ring-caution/20",
      "[&.holdem-action-dock--waiting]:border-line [&.holdem-action-dock--waiting]:bg-panel/80",
      "group-has-[.holdem-player:empty]/app:has-[.holdem-controls:empty]:hidden",
    ].join(" "),
  );
  readonly #controls = createElement(
    "div",
    "holdem-controls grid min-h-[104px] grid-cols-1 content-center max-sm:min-h-[100px]",
  );
  #mobileActivePanel: MobilePanel | null = null;
  readonly #mobileRailBar = createElement(
    "div",
    "holdem-mobile-rail-bar hidden max-lg:grid max-lg:grid-cols-2 max-lg:gap-2 has-[button[hidden]]:max-lg:grid-cols-1",
    "",
    "mobile-rail-bar",
  );
  readonly #mobileTrackerToggle: HTMLButtonElement;
  readonly #mobileLogToggle: HTMLButtonElement;
  readonly #tracker = createElement(
    "div",
    "holdem-tracker-slot empty:hidden max-lg:data-[mobile-open=false]:hidden",
    "",
    "tracker-slot",
  );
  readonly #log = createElement(
    "div",
    `holdem-log ${holdemSurfaces.railPanel} max-lg:data-[mobile-open=false]:hidden lg:flex lg:min-h-0 lg:flex-1 lg:flex-col`,
  );
  readonly #logTitle = createElement(
    "strong",
    `holdem-log-title block ${holdemTypography.panelTitle}`,
  );
  readonly #logCount = createElement(
    "span",
    "holdem-log-count text-xs font-medium text-ink-muted tabular-nums",
  );
  readonly #history = createElement(
    "ol",
    "holdem-history mt-1.5 grid min-h-25 max-h-56 content-start divide-y divide-line/60 overflow-y-auto pr-0.5 text-xs/[1.4] lg:min-h-0 lg:flex-1 lg:max-h-none",
  );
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
    this.#callbacks = callbacks;
    this.#labels = getHoldemLabels(options.locale);
    const { signal } = this.#lifetime;

    this.#isSoundOwner = sound === undefined;
    this.#sound = sound ?? new HoldemSoundEngine();
    try {
      const unlock = () => this.#trySound(() => this.#sound.unlock());
      this.#root.addEventListener("pointerdown", unlock, { signal, passive: true });
      this.#root.addEventListener("keydown", unlock, { signal, passive: true });
      this.#rules = new HoldemRulesDialog({
        labels: this.#labels,
        onOpen: () => {
          this.#toolbar.closeSettings();
          this.#termTooltip.hide();
          this.#clearVignette();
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
          this.#renderTracker();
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
      this.#dock.append(this.#controls);
      this.#main.append(this.#board.element, this.#dock);

      this.#rail = createElement(
        "aside",
        `holdem-rail ${holdemSurfaces.hideInLobby} flex min-h-0 flex-col gap-2.5 max-sm:gap-2 lg:h-0 lg:min-h-full`,
      );
      const mobileRailId = ++nextMobileRailId;
      this.#tracker.id = `holdem-mobile-tracker-panel-${mobileRailId}`;
      this.#log.id = `holdem-mobile-log-panel-${mobileRailId}`;
      this.#mobileTrackerToggle = this.#createMobileToggle("tracker");
      this.#mobileLogToggle = this.#createMobileToggle("log");
      this.#mobileRailBar.setAttribute("role", "region");
      this.#mobileRailBar.append(this.#mobileTrackerToggle, this.#mobileLogToggle);
      const logHeader = createElement(
        "div",
        "holdem-log-header flex items-baseline justify-between gap-2",
      );
      logHeader.append(this.#logTitle, this.#logCount);
      this.#log.append(logHeader, this.#history);
      this.#setMobilePanel(null);
      this.#rail.append(this.#mobileRailBar, this.#tracker, this.#log);
      this.#rail.addEventListener("keydown", (event) => this.#dismissMobilePanel(event), {
        signal,
      });
      stage.append(this.#main, this.#rail, this.#overlay);
      const { element, shortcutHelp } = this.#toolbar;
      this.#vignette.setAttribute("aria-hidden", "true");
      this.#vignette.addEventListener("animationend", () => this.#settleVignette(), { signal });
      this.#root.append(this.#vignette, element, stage, shortcutHelp, this.#rules.backdrop);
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

    const amount = this.#controls.querySelector("input")?.value;
    const controls = () => this.#controls.querySelectorAll<HTMLElement>("button, input");
    const focusIndex = Array.from(controls()).findIndex((node) => node === document.activeElement);

    this.#renderSnapshot(resolvedOverrides);

    const slider = this.#controls.querySelector("input");

    if (slider && amount !== undefined) {
      slider.value = amount;
      slider.dispatchEvent(new Event("input"));
    }

    if (focusIndex >= 0) {
      controls()[focusIndex]?.focus({ preventScroll: true });
    }

    this.#termTooltip.refresh();
  }

  /** 핸드가 시작되기 전에도 보이는 문구와 접근성 이름을 현재 언어로 맞춥니다. */
  #applyStaticLabels() {
    const labels = this.#labels;
    this.#root.lang = labels.locale;
    this.#board.setLocale(labels);
    this.#logTitle.textContent = labels.log;
    this.#mobileRailBar.setAttribute("aria-label", labels.mobileRailLabel);
    this.#syncRailSummary();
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

  /** 규칙 대화상자가 열려 있는지 반환합니다. */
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

      if (!isTransitionEnabled) {
        this.#vignetteSettleAtMs = null;
      }
    }

    const isLocaleRefresh = lastRender !== null && lastRender.locale !== labels.locale;
    this.#lastRender = { view, legalActions, options, locale: labels.locale };

    this.#toolbar.updateState(view, options);
    this.#syncDock(view);

    // 같은 정산을 다시 받으면 카드 공개와 함께 재생 중인 비네트를 유지합니다.
    if (!isSameSettlement) {
      this.#syncVignette(transition);
    } else if (previous.matchWinnerId !== view.matchWinnerId) {
      this.#syncVignette(null);
    }

    const activeFocusKey =
      this.#root.querySelector<HTMLElement>(":focus[data-focus-key]")?.dataset.focusKey;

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
      this.#renderTracker();
      this.#board.render(view, previous, transition, labels, {
        hint: this.#toolbar.isHintEnabled ? hint : null,
        statusMessage: options.statusMessage ?? description?.status,
      });
      renderActionHistory(this.#history, view, labels, transition?.latestAction != null);
    }

    // 호스트는 경고만 바뀌어도 새 뷰와 허용 액션을 전달합니다.
    const canPreserveBet =
      isSamePosition &&
      lastRender !== null &&
      view.result === null &&
      previous.result === null &&
      viewerSeat !== undefined &&
      viewerSeat.id === view.actingSeatId &&
      previous.actingSeatId === viewerSeat.id &&
      previous.street === view.street &&
      previous.currentBet === view.currentBet &&
      previous.seats.find(({ id }) => id === viewerSeat.id)?.streetBet === viewerSeat.streetBet &&
      hasSameActions(lastRender.legalActions, legalActions);
    const canPreserveControls =
      !isLocaleRefresh &&
      (canPreserveBet || (isSameSettlement && !hasSeatChanges)) &&
      lastRender !== null &&
      lastRender.view.matchWinnerId === view.matchWinnerId &&
      lastRender.options.canAdvanceHand === options.canAdvanceHand &&
      lastRender.options.canRematch === options.canRematch &&
      lastRender.options.canReturnToLobby === options.canReturnToLobby &&
      lastRender.options.waitingMessage === options.waitingMessage &&
      lastRender.options.isSoloControlsVisible === options.isSoloControlsVisible &&
      lastRender.options.canStartNewMatch === options.canStartNewMatch;

    if (!canPreserveControls) {
      this.#turn.abort();
      this.#turn = new AbortController();
      if (view.viewerSeatId === null) {
        this.#controls.replaceChildren();
      } else if (description) {
        const delay = transition?.settlementDelayMs ?? 0;
        const { summary } = description;
        this.#renderSettlement(view, viewerSeat, options, summary, isSameSettlement, delay);
      } else {
        this.#renderControls(view, viewerSeat, legalActions, options);
      }
    }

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

    cleanup(() => this.#turn.abort());
    cleanup(() => this.#lifetime.abort());
    cleanup(() => this.#overlayObserver?.disconnect());
    cleanup(() => this.#termTooltip?.dispose());
    cleanup(() => this.#rules?.dispose());
    cleanup(() => this.#clearVignette());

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
    this.#vignetteSettleAtMs = null;

    return errors;
  }

  /** 대기실이 열린 동안 가려진 테이블과 사이드 레일을 키보드 탐색에서 제외합니다. */
  #syncOverlayVisibility() {
    const hasOverlay = this.#overlay.childElementCount > 0;
    this.#main.inert = hasOverlay;
    this.#rail.inert = hasOverlay;

    if (hasOverlay) {
      this.#toolbar.closeSettings();
      this.#termTooltip.hide();
    }

    // 덮개가 닫히는 사이에 새로 시작한 연출은 끊지 않습니다.
    if (hasOverlay || this.#vignette.dataset.vignette === undefined) {
      this.#syncVignette(null);
    }
  }

  /** 내 차례와 상대를 기다리는 동안을 액션 도크의 테두리와 배경으로 구분합니다. */
  #syncDock(view: SeatTableView) {
    const isActive = isViewerTurn(view);
    const isWaiting = view.result === null && view.viewerSeatId !== null && !isActive;
    this.#dock.classList.toggle("holdem-action-dock--active", isActive);
    this.#dock.classList.toggle("holdem-action-dock--waiting", isWaiting);
  }

  /**
   * 현재 핸드 상태를 화면 외곽 비네트에 반영합니다.
   *
   * @param transition - 기존 정산 시점에 맞춰 현재 상태를 복원할 때는 `null`을 전달합니다.
   */
  #syncVignette(transition: TableTransition | null) {
    const view = this.#lastRender?.view;

    // 규칙 모달이나 대기실이 테이블을 가린 동안에도 카드 공개는 계속됩니다.
    if (!view || view.result === null) {
      this.#vignetteSettleAtMs = null;
    } else if (transition?.isSettledNow) {
      this.#vignetteSettleAtMs =
        transition.settlementDelayMs > 0 ? Date.now() + transition.settlementDelayMs : null;
    }

    if (!view || this.#overlay.childElementCount > 0 || this.#rules.isOpen()) {
      this.#clearVignette();
      return;
    }

    if (view.result !== null) {
      const { viewerOutcome } =
        transition ??
        describeTableTransition(null, view, HOLDEM_PACING_PROFILES[this.#toolbar.speed]);
      const remainingDelayMs =
        transition === null && this.#vignetteSettleAtMs !== null
          ? Math.max(0, this.#vignetteSettleAtMs - Date.now())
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
        this.#clearVignette();
      }

      return;
    }

    if (transition?.latestAction?.action.type === "all-in" && !isReducedMotion()) {
      this.#showVignette("all-in", true);
    } else if (isViewerTurn(view)) {
      this.#showVignette("turn", transition?.isViewerTurnStart ?? false);
    } else {
      this.#clearVignette();
    }
  }

  /** 상태별 비네트를 표시하고, 같은 상태가 이어져도 연출은 처음부터 재생합니다. */
  #showVignette(state: VignetteState, isAnimated: boolean, settlementDelayMs = 0) {
    const { tint, opacity, animation } = vignetteStyles[state];
    const node = this.#vignette;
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

  /** 짧은 충격이 끝나면 비네트를 지우고, 내 차례라면 차례 표시로 되돌립니다. */
  #settleVignette() {
    const { vignette } = this.#vignette.dataset;

    if (vignette === "win" || vignette === "match-win" || vignette === "loss") {
      this.#vignetteSettleAtMs = null;
    }

    if (vignette === "all-in" || vignette === "loss") {
      this.#syncVignette(null);
    }
  }

  /** 진행 중인 연출까지 멈추고 비네트를 즉시 숨깁니다. */
  #clearVignette() {
    const node = this.#vignette;
    delete node.dataset.vignette;
    node.style.background = "";
    node.style.transition = "";
    node.style.removeProperty("--settle-delay");
    node.className = `${vignetteBase} opacity-0`;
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

  /** 현재 차례에 허용된 액션과 단축키만 활성화합니다. */
  #renderControls(
    view: SeatTableView,
    viewerSeat: PublicSeatView | undefined,
    legalActions: LegalActions,
    options: HoldemTableRenderOptions,
  ) {
    const { seats, actingSeatId } = view;
    const labels = this.#labels;

    if (view.viewerSeatId === actingSeatId) {
      const { element, shortcuts } = renderActions(
        view,
        legalActions,
        labels,
        (action) => this.#callbacks.onAction(action),
        this.#playClick,
        this.#turn.signal,
      );
      this.#controls.replaceChildren(element);
      this.#toolbar.bindTurnShortcuts(shortcuts, this.#turn.signal);

      return;
    }

    const { isSoloControlsVisible = true, canStartNewMatch = true, waitingMessage } = options;
    const actor = seats.find(({ id }) => id === actingSeatId);
    const status = createElement(
      "div",
      `${dockStatus} flex flex-wrap items-center justify-center gap-2`,
      "",
      "dock-status",
    );

    if (viewerSeat?.stack === 0 && viewerSeat.isSittingOut) {
      status.textContent = `${labels.eliminatedNotice} (${labels.spectating}${actor ? ` - ${actor.name}` : ""})`;

      if (isSoloControlsVisible && canStartNewMatch) {
        status.append(this.#rematchButton(labels.playAgain, holdemButtons.primary));
      }
    } else if (viewerSeat?.hasFolded) {
      status.textContent = `${labels.foldedSpectating}${actor ? ` (${labels.waitingForActor}: ${actor.name})` : ""}`;
    } else {
      status.textContent = actor
        ? `${labels.waitingForActor}: ${actor.name}`
        : (waitingMessage ?? "");
    }

    this.#controls.replaceChildren(status);
  }

  /** 정산 요약의 공개 시점을 지키면서 변경된 버튼과 대기 문구를 반영합니다. */
  #renderSettlement(
    view: SeatTableView,
    viewerSeat: PublicSeatView | undefined,
    options: HoldemTableRenderOptions,
    handSummary: string,
    isSameSettlement: boolean,
    settlementDelayMs: number,
  ) {
    const labels = this.#labels;
    const { matchWinnerId, seats } = view;
    const isMatchOver = matchWinnerId !== null;
    const isSolo = options.isSoloControlsVisible ?? true;
    const isEliminated = isSolo && viewerSeat?.stack === 0;
    const testId = isMatchOver ? "match-summary" : "hand-summary";
    const current = isSameSettlement
      ? this.#controls.querySelector<HTMLElement>(`.holdem-${testId}`)
      : null;
    const hasViewerWon = matchWinnerId === view.viewerSeatId;
    const classes = isMatchOver
      ? `holdem-match-summary text-center text-sm leading-snug font-semibold ${hasViewerWon ? "text-positive" : "text-ink"}`
      : "holdem-hand-summary truncate text-center text-xs/[1.4] text-ink-muted";
    const summary = current ?? createElement("p", classes, "", testId);
    let message = isEliminated ? `${labels.eliminatedNotice} ${handSummary}` : handSummary;
    if (isMatchOver) {
      const winnerName = seats.find(({ id }) => id === matchWinnerId)?.name ?? matchWinnerId;
      const title = hasViewerWon ? labels.matchVictory : `${winnerName}${labels.wonMatchSuffix}`;
      message = `${title} (${view.handNumber}${labels.handsPlayedSuffix})`;
    }
    if (summary.textContent !== message) {
      summary.textContent = message;
      if (!isMatchOver || current) {
        summary.title = isMatchOver ? "" : message;
      }
    }

    const actions = isMatchOver
      ? this.#matchActions(options, isSolo)
      : this.#handActions(options, isEliminated);
    if (current) {
      current.nextElementSibling?.replaceWith(actions);
      return;
    }
    if (settlementDelayMs > 0) {
      summary.classList.add(
        "motion-safe:animate-[holdem-status-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
      );
      summary.style.setProperty("--settle-delay", `${settlementDelayMs}ms`);
    }
    const name = isMatchOver ? "holdem-match-over" : "holdem-settled-dock";
    const dock = createElement("div", `${name} grid grid-cols-1 gap-2`);
    dock.append(summary, actions);
    this.#controls.replaceChildren(dock);
  }

  /** 매치가 끝난 뒤 재경기와 대기실 복귀 권한에 맞는 버튼을 표시합니다. */
  #matchActions(options: HoldemTableRenderOptions, isSolo: boolean) {
    const { canRematch = options.canStartNewMatch ?? true, canReturnToLobby } = options;
    const { onReturnToLobby } = this.#callbacks;
    const { playAgain, rematch, p2p } = this.#labels;
    const row = createElement("div", "flex flex-wrap items-center justify-center gap-2");

    if (canRematch) {
      const button = this.#rematchButton(isSolo ? playAgain : rematch, primary);
      row.append(button);
      this.#toolbar.bindNextShortcuts(button, this.#turn.signal);
    }

    if (canReturnToLobby && onReturnToLobby) {
      row.append(this.#dockButton("match-lobby", p2p.returnToLobby, secondary, onReturnToLobby));
    }

    if (!canRematch && !canReturnToLobby) {
      row.append(waitingStatus(options.waitingMessage ?? p2p.waitingForRematch));
    }

    return row;
  }

  /** 탈락 직후 재경기 버튼이 있어도 단축키는 다음 핸드에 연결합니다. */
  #handActions(options: HoldemTableRenderOptions, isEliminated: boolean) {
    const { nextHand, playAgain, p2p } = this.#labels;

    if (options.canAdvanceHand === false) {
      return waitingStatus(options.waitingMessage ?? p2p.waitingForNextHand);
    }

    const canReplay = isEliminated && options.canStartNewMatch !== false;
    const classes = canReplay ? secondary : `${holdemButtons.primary} w-full`;
    const next = this.#dockButton("next-hand", nextHand, classes, () =>
      this.#callbacks.onNextHand(),
    );
    this.#toolbar.bindNextShortcuts(next, this.#turn.signal);

    if (!canReplay) {
      return next;
    }

    const row = createElement("div", "flex flex-wrap items-center gap-2");
    row.append(this.#rematchButton(playAgain, primary), next);

    return row;
  }

  /** 재경기 버튼을 누르면 `onRematch`를 호출하고, 생략된 경우 `onNewMatch`를 호출합니다. */
  #rematchButton(label: string, classes: string) {
    return this.#dockButton("rematch", label, classes, () =>
      (this.#callbacks.onRematch ?? this.#callbacks.onNewMatch)(),
    );
  }

  /** 도크 버튼의 효과음과 입력을 현재 차례에만 연결합니다. */
  #dockButton(testId: string, label: string, classes: string, onClick: () => void) {
    return createHoldemButton({
      testId,
      label,
      className: `holdem-${testId} ${classes}`,
      signal: this.#turn.signal,
      onClick: () => {
        this.#playClick();
        onClick();
      },
    });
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

  /** 트래커를 다시 켜면 가장 최근에 분석한 패를 표시합니다. */
  #renderTracker() {
    if (this.#toolbar.isTrackerVisible) {
      this.#tracker.replaceChildren(renderDeckTracker(this.#lastHint, this.#labels));
    } else {
      this.#tracker.replaceChildren();
    }

    this.#syncRailSummary();
  }

  /** 같은 버튼을 다시 누르면 패널을 접고, 다른 버튼을 누르면 그 패널만 펼칩니다. */
  #createMobileToggle(panel: MobilePanel) {
    const toggle = createHoldemButton({
      testId: `mobile-${panel}-toggle`,
      className: `holdem-mobile-rail-toggle ${holdemButtons.secondary} justify-between px-3 text-xs`,
      label: "",
      signal: this.#lifetime.signal,
      onClick: () => this.#setMobilePanel(this.#mobileActivePanel === panel ? null : panel),
    });
    const { id } = panel === "tracker" ? this.#tracker : this.#log;
    toggle.setAttribute("aria-controls", id);

    return toggle;
  }

  /** 펼침 상태는 모바일 배치에만 반영하고 트래커 표시 설정은 바꾸지 않습니다. */
  #setMobilePanel(panel: MobilePanel | null) {
    const isTrackerOpen = String(panel === "tracker");
    const isLogOpen = String(panel === "log");
    this.#mobileActivePanel = panel;
    this.#tracker.dataset.mobileOpen = isTrackerOpen;
    this.#mobileTrackerToggle.setAttribute("aria-expanded", isTrackerOpen);
    this.#log.dataset.mobileOpen = isLogOpen;
    this.#mobileLogToggle.setAttribute("aria-expanded", isLogOpen);
  }

  /** 기록 건수와 모바일 요약을 갱신하고, 트래커를 끄면 펼친 트래커도 접습니다. */
  #syncRailSummary() {
    const labels = this.#labels;
    const { trackerToggle } = labels.hint;
    const { isTrackerVisible } = this.#toolbar;
    const hint = isTrackerVisible ? this.#lastHint : null;
    const logCount = this.#lastRender?.view.log.length ?? 0;
    this.#logCount.textContent = `${logCount}${labels.logCountSuffix}`;
    this.#mobileTrackerToggle.hidden = !isTrackerVisible;
    this.#mobileTrackerToggle.textContent = hint
      ? `${trackerToggle} · ${describeTrackerSummary(hint, labels)}`
      : trackerToggle;
    this.#mobileLogToggle.textContent = `${labels.logShort} (${logCount})`;

    if (!isTrackerVisible && this.#mobileActivePanel === "tracker") {
      this.#setMobilePanel(null);
    }
  }

  /** 레일 안에서 Escape를 누르면 패널을 접고 포커스를 해당 버튼으로 되돌립니다. */
  #dismissMobilePanel(event: KeyboardEvent) {
    const panel = this.#mobileActivePanel;

    if (event.key !== "Escape" || event.defaultPrevented || event.repeat || panel === null) {
      return;
    }

    event.preventDefault();
    this.#setMobilePanel(null);
    const toggle = panel === "tracker" ? this.#mobileTrackerToggle : this.#mobileLogToggle;
    toggle.focus();
  }
}
