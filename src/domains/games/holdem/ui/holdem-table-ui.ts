// cspell:words allin haspopup prefs
import { HoldemSoundEngine, type HoldemSoundPlayer } from "../audio/holdem-sound-engine.ts";
import { HOLDEM_HAND_EXAMPLES } from "../constants/holdem-hand-examples.ts";
import { HOLDEM_STREETS } from "../constants/holdem-streets.ts";
import {
  DEFAULT_HOLDEM_SPEED,
  HOLDEM_PACING_PROFILES,
  HOLDEM_SPEEDS,
  type HoldemSpeed,
} from "../constants/pacing.ts";
import { analyzeHandHint } from "../engine/analyze-hand-hint.ts";
import type {
  ActionLogEntry,
  HandResult,
  LegalActions,
  PlayerAction,
  PublicSeatView,
  SeatTableView,
  Street,
} from "../types/game.ts";
import type { HandHint } from "../types/hand-hint.ts";
import type { HoldemTermKey } from "../types/holdem-term-key.ts";
import { createCardElement } from "./create-card-element.ts";
import { createElement } from "./create-element.ts";
import { describeTableTransition, type TableTransition } from "./describe-table-transition.ts";
import { formatCardCode } from "./format-card-code.ts";
import { formatDecisionText } from "./format-decision-text.ts";
import { formatHandSummary } from "./format-hand-summary.ts";
import { getHandTermKey } from "./get-hand-term-key.ts";
import { getHoldemLabels, type HoldemLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";
import { HoldemTermTooltip, type HoldemTooltipContent } from "./holdem-term-tooltip.ts";
import { renderActions, type RenderedActions } from "./render-actions.ts";
import { renderDeckTracker } from "./render-deck-tracker.ts";
import { renderRulesGuide } from "./render-rules-guide.ts";
import { renderSeat } from "./render-seat.ts";

import "./holdem.css";

/** 매치 컨트롤러에 플레이어의 선택과 설정 변경을 알리는 콜백입니다. */
export interface HoldemTableUiCallbacks {
  /** 현재 차례인 플레이어의 액션을 제출합니다. */
  readonly onAction: (action: PlayerAction) => void;
  /** 정산이 끝난 뒤 다음 핸드를 요청합니다. */
  readonly onNextHand: () => void;
  /** 현재 인원으로 새 매치를 시작합니다. */
  readonly onNewMatch: () => void;
  /** 탈락하거나 매치가 끝난 뒤 재경기를 요청합니다. 생략하면 `onNewMatch`를 호출합니다. */
  readonly onRematch?: () => void;
  /** 매치가 끝난 뒤 멀티플레이 방장이 대기실로 돌아갑니다. */
  readonly onReturnToLobby?: () => void;
  /** 선택한 인원으로 새 싱글플레이 매치를 요청합니다. */
  readonly onSeatCountChange?: (seatCount: 2 | 4 | 6) => void;
  /** 툴바에서 선택한 진행 속도를 알립니다. */
  readonly onSpeedChange?: (speed: HoldemSpeed) => void;
  /** 버튼이나 단축키로 바꾼 음소거 상태를 알립니다. */
  readonly onMuteChange?: (isMuted: boolean) => void;
  /** 내 카드 강조 표시와 족보 배지의 표시 여부를 알립니다. */
  readonly onHintChange?: (isHintEnabled: boolean) => void;
  /** 덱 트래커의 표시 여부를 알립니다. */
  readonly onTrackerChange?: (isTrackerVisible: boolean) => void;
}

/** 테이블의 초기 설정, 효과음 재생기, 컨트롤러 콜백을 지정합니다. */
export interface HoldemTableUiOptions {
  /** @defaultValue `"en"` */
  readonly locale?: string;
  /** @defaultValue `2` */
  readonly initialSeatCount?: 2 | 4 | 6;
  /** @defaultValue `"normal"` */
  readonly initialSpeed?: HoldemSpeed;
  /** @defaultValue `false` */
  readonly isInitiallyMuted?: boolean;
  /** @defaultValue `true` */
  readonly isHintInitiallyEnabled?: boolean;
  /** @defaultValue `true` */
  readonly isTrackerInitiallyVisible?: boolean;
  /** 테이블을 닫으면 예약된 효과음을 취소합니다. 직접 전달한 재생기는 호출자가 정리합니다. */
  readonly sound?: HoldemSoundPlayer;
  /** 플레이어의 선택과 설정 변경을 전달받습니다. */
  readonly callbacks: HoldemTableUiCallbacks;
}

/** 현재 화면에서 허용할 동작과 표시할 상태 메시지를 지정합니다. */
export interface HoldemTableRenderOptions {
  /** @defaultValue `true` */
  readonly canAdvanceHand?: boolean;
  /** @defaultValue `true` */
  readonly canStartNewMatch?: boolean;
  /** @defaultValue `canStartNewMatch`의 값 */
  readonly canRematch?: boolean;
  /** @defaultValue `false` */
  readonly canReturnToLobby?: boolean;
  /** 차례를 기다리는 동안 하단에 표시할 안내 문구입니다. */
  readonly waitingMessage?: string | null;
  /** @defaultValue 현재 테이블 상태에 따른 안내 문구 */
  readonly statusMessage?: string | null;
  /** @defaultValue `true` */
  readonly isSoloControlsVisible?: boolean;
  /**
   * 핸드 정보가 이전과 같아도 새 핸드로 간주할지 지정합니다.
   *
   * @defaultValue `false`
   */
  readonly isNewHandForced?: boolean;
  /**
   * 전환 애니메이션과 효과음을 재생할지 지정합니다.
   *
   * @defaultValue `true`
   */
  readonly isTransitionEnabled?: boolean;
}

const neutralTransition: TableTransition = {
  isNewHand: false,
  isSameHand: true,
  revealedHoleCards: [],
  revealDurationMs: 0,
  dealtBoardCards: [],
  isAllInRunout: false,
  settlementDelayMs: 0,
  latestAction: null,
  hasPotChanged: false,
  changedStackSeatIds: [],
  isViewerTurnStart: false,
  isSettledNow: false,
  isViewerWinner: false,
};

const seatCounts: readonly (2 | 4 | 6)[] = [2, 4, 6];
const emptySet: ReadonlySet<string> = new Set();

const compactRow = "flex flex-wrap items-center gap-2 max-sm:gap-1.5";
const toolbarBadge = "rounded-full bg-panel px-2 py-[0.35rem]";
const preferenceToggle = `${holdemButtons.base} inline-flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-control bg-elevated px-2 font-semibold text-ink-muted aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-canvas`;
const termStyle =
  "cursor-help underline decoration-ink-muted/60 decoration-dotted underline-offset-[2px]";
const termTarget =
  "relative max-sm:after:absolute max-sm:after:-inset-y-2.5 max-sm:after:-inset-x-1 max-sm:after:content-[''] max-sm:min-h-6 max-sm:min-w-9";
const streetStep = `${termTarget} cursor-help rounded-sm py-1 max-sm:px-1`;
const activeStreet = `holdem-street ${streetStep} bg-ink px-2 font-semibold text-canvas motion-safe:[&.holdem-street--changed]:animate-[holdem-street-pulse_var(--duration-slow)_var(--ease-out)]`;
// 단계가 바뀌어도 옆 버튼이 밀리지 않도록 굵은 글자의 너비를 미리 확보합니다.
const inactiveStreet = `${streetStep} px-2 font-medium underline decoration-dotted underline-offset-[2px] before:invisible before:block before:h-0 before:font-semibold before:content-[attr(aria-label)]`;
const panelFrame = "rounded-2xl border border-line-strong";
const hideInLobby = "group-has-[.holdem-overlay:not(:empty)]/app:hidden";
const dockStatus = "holdem-dock-status text-center text-sm leading-snug text-ink-muted";

function toolbarDivider() {
  const divider = createElement(
    "span",
    "holdem-toolbar-divider h-5 w-px shrink-0 bg-line max-sm:hidden",
  );
  divider.setAttribute("aria-hidden", "true");

  return divider;
}

/** 상속받은 속성을 제외하고 용어 사전에 직접 등록된 키만 허용합니다. */
function hasOwnKey<T extends object>(record: T, key: string): key is keyof T & string {
  return Object.hasOwn(record, key);
}

/** 설명을 열고 닫을 수 있는 용어 버튼을 만듭니다. */
function termButton(key: HoldemTermKey, classes: string, text = "", testId?: string) {
  const trigger = createElement("button", classes, text, testId);
  trigger.type = "button";
  trigger.dataset.term = key;
  trigger.setAttribute("aria-expanded", "false");

  return trigger;
}

/** 좌석과 트래커에 같은 용어가 있어도 포커스가 원래 위치로 돌아가게 합니다. */
function assignTermFocusKeys(container: HTMLElement, scope: "seat" | "tracker") {
  const triggers = container.querySelectorAll<HTMLElement>(
    "button[data-term]:not([data-focus-key])",
  );

  for (const trigger of triggers) {
    const term = trigger.dataset.term;
    const draw = trigger.closest(".holdem-tracker-draw");
    const category = draw?.querySelector<HTMLElement>(".holdem-tracker-category")?.dataset.term;

    if (category) {
      trigger.dataset.focusKey =
        term === category ? `draw:${category}` : `draw:${category}:${term}`;
    } else {
      trigger.dataset.focusKey = `${scope}:${term}`;
    }
  }
}

function button(
  name: string,
  label: string,
  onClick: () => void,
  signal: AbortSignal,
  classes: string,
) {
  const control = createElement("button", `holdem-${name} ${classes}`, label, name);
  control.type = "button";
  control.addEventListener("click", onClick, { signal });

  return control;
}

function soundIcon(isMuted: boolean) {
  const icon = createElement(
    "span",
    "holdem-sound-icon inline-flex size-4 flex-none items-center justify-center",
  );
  icon.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  const indicator = isMuted ? "M3 3L21 21" : "M15 8Q19 12 15 16M18 5Q25 12 18 19";
  path.setAttribute("d", `M3 9H7L12 5V19L7 15H3Z${indicator}`);
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "2");
  path.setAttribute("stroke-linejoin", "round");
  path.setAttribute("stroke-linecap", "round");
  svg.append(path);
  icon.append(svg);

  return icon;
}

/** 같은 효과가 연달아 발생해도 매번 애니메이션을 처음부터 재생합니다. */
function animate(node: HTMLElement, name: string, isActive: boolean) {
  if (isActive && node.classList.contains(name)) {
    node.classList.remove(name);
    node.getBoundingClientRect();
  }

  node.classList.toggle(name, isActive);
}

/** 테이블과 하단 요약에 공통으로 표시할 승자 이름, 공개된 족보와 수령액을 반환합니다. */
function describeWinners(
  seats: readonly PublicSeatView[],
  result: HandResult,
  labels: HoldemLabels,
) {
  return seats
    .filter(({ id }) => result.winners.includes(id))
    .map(({ id, name }) => {
      const hand = result.showdowns.find(({ seatId }) => seatId === id)?.hand;
      const description = hand ? `${name} (${labels.categories[hand.category]})` : name;

      return { description, payout: result.payouts[id] };
    });
}

/** 같은 팟을 여러 명이 나눠 가진 경우와 각 팟의 승자가 다른 경우를 구분합니다. */
function tableStatus(view: SeatTableView, labels: HoldemLabels) {
  const { result, matchWinnerId, actingSeatId, seats } = view;

  if (result) {
    const hasSplitPot = result.potBreakdown.some(({ winners }) => winners.length > 1);
    const summaries = describeWinners(seats, result, labels).map(({ description }) => description);
    const title = hasSplitPot ? labels.splitPot : labels.winner;
    const end = matchWinnerId === null ? "" : `${labels.matchOver} / `;

    return `${end}${title} - ${summaries.join(", ")}`;
  }

  const actor = seats.find(({ id }) => id === actingSeatId);

  if (actor === undefined) {
    return "";
  }

  return actor.id === view.viewerSeatId ? labels.yourTurn : `${labels.toAct} - ${actor.name}`;
}

/** 모션 감소 설정을 확인할 수 없으면 기본 재생 일정을 따릅니다. */
function isReducedMotionPreferred() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** 카드 공개 시점에 맞춰 효과음을 재생합니다. */
function playTransition(
  sound: HoldemSoundPlayer,
  transition: TableTransition,
  cardStaggerMs: number,
) {
  if (transition.isNewHand) {
    sound.playShuffle();
    sound.playDeal(2, cardStaggerMs, 120);
  }

  switch (transition.latestAction?.action.type) {
    case "check":
      sound.playCheck();
      break;
    case "fold":
      sound.playFold();
      break;
    case "call":
      sound.playChips("call");
      break;
    case "bet":
    case "raise":
      sound.playChips("bet");
      break;
    case "all-in":
      sound.playChips("all-in");
      break;
  }

  const cardCueDelays = [
    ...transition.revealedHoleCards.flatMap(({ cardDelaysMs }) => cardDelaysMs),
    ...transition.dealtBoardCards.map(({ delayMs }) => delayMs),
  ];

  for (const delayMs of cardCueDelays) {
    sound.playDeal(1, 0, delayMs);
  }

  if (transition.isSettledNow) {
    sound.playShowdown(transition.isViewerWinner, transition.settlementDelayMs);
  } else if (transition.isViewerTurnStart) {
    sound.playTurnCue();
  }
}

function isInputField(target: EventTarget | null) {
  return (
    (target instanceof HTMLElement && target.isContentEditable) ||
    (target instanceof Element && Boolean(target.closest("input, textarea, select")))
  );
}

/** 키 입력을 직접 처리하는 컨트롤과 툴바 확장 영역을 구분합니다. */
function isKeyboardOwner(target: EventTarget | null) {
  return (
    isInputField(target) ||
    (target instanceof Element && Boolean(target.closest("button, a, .holdem-toolbar-extra")))
  );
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

/** 정산 중 다시 받은 좌석에서 표시할 정보와 공개된 카드가 같은지 확인합니다. */
function hasSameSeat(previous: PublicSeatView, seat: PublicSeatView) {
  return (
    previous.id === seat.id &&
    previous.name === seat.name &&
    previous.stack === seat.stack &&
    previous.hasFolded === seat.hasFolded &&
    previous.isSittingOut === seat.isSittingOut &&
    previous.isAllIn === seat.isAllIn &&
    previous.holeCardCount === seat.holeCardCount &&
    previous.holeCards?.length === seat.holeCards?.length &&
    (seat.holeCards === null ||
      seat.holeCards.every((card, index) => {
        const prior = previous.holeCards?.[index];
        return prior?.rank === card.rank && prior.suit === card.suit;
      }))
  );
}

/** 승자가 최종 족보에 사용한 카드를 테이블과 각 좌석에 표시합니다. */
function winningCardCodes(result: HandResult | null) {
  return new Set(
    result?.showdowns
      .filter(({ seatId }) => result.winners.includes(seatId))
      .flatMap(({ hand }) => hand.bestCards.map(formatCardCode)),
  );
}

/** 정산 결과를 복원할 때 새로 삽입한 요소에서 승리 연출이 반복되지 않게 합니다. */
function suppressSettlementAnimation(container: HTMLElement) {
  for (const node of container.querySelectorAll<HTMLElement>(
    ".holdem-seat--winner, .holdem-card--winner, .holdem-winnings",
  )) {
    node.style.animationName = "none";
  }
}

/** 플레이어에게 공개된 테이블을 표시하고 차례가 바뀌어도 모드별 컨트롤과 대기실을 유지합니다. */
export class HoldemTableUi {
  readonly #lifetime = new AbortController();
  #turn = new AbortController();
  #dialogAbort?: AbortController;
  readonly #turnShortcuts = new Map<string, HTMLButtonElement>();
  #labels: HoldemLabels;
  readonly #callbacks: HoldemTableUiCallbacks;
  readonly #sound: HoldemSoundPlayer;
  readonly #isSoundOwner: boolean;
  #speed: HoldemSpeed;
  #isHintEnabled: boolean;
  #isTrackerVisible: boolean;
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
      "holdem-app group/app mx-auto flex min-h-[calc(100dvh-var(--app-bar-height))] w-full max-w-app min-w-0 flex-col gap-2",
      "bg-canvas px-[clamp(0.75rem,2vw,1.25rem)] py-2",
      "text-sm leading-snug wrap-anywhere text-ink tabular-nums [&_*:not(button)]:min-w-0",
      "max-sm:p-2.5",
    ].join(" "),
    "",
    "app",
  );
  readonly #picker = createElement(
    "div",
    `holdem-seat-count ${holdemButtons.track} max-sm:flex-auto`,
  );
  readonly #choices;
  readonly #restart: HTMLButtonElement;
  readonly #matchDivider = toolbarDivider();
  readonly #prefs = createElement(
    "div",
    "holdem-prefs flex flex-wrap items-center gap-1.5 max-sm:w-full",
  );
  readonly #rulesToggle: HTMLButtonElement;
  readonly #speedPicker = createElement(
    "div",
    `holdem-speed ${holdemButtons.track} max-sm:flex-auto`,
    "",
    "speed",
  );
  readonly #speedChoices;
  readonly #soundToggle: HTMLButtonElement;
  readonly #soundLabel = createElement("span", "holdem-sound-label");
  readonly #hintToggle: HTMLButtonElement;
  readonly #trackerToggle: HTMLButtonElement;
  readonly #preferenceShortcuts: ReadonlyMap<string, HTMLButtonElement>;
  readonly #hand = createElement("span", `holdem-hand ${toolbarBadge}`);
  readonly #blinds = termButton(
    "table:blinds",
    `holdem-blinds ${toolbarBadge} ${termStyle} ${termTarget}`,
  );
  readonly #extra = createElement(
    "div",
    `holdem-toolbar-extra ${compactRow} max-w-full justify-between empty:hidden has-[>:nth-child(2)]:flex-auto max-sm:flex-auto`,
    "",
    "toolbar-extra",
  );
  readonly #main: HTMLElement;
  readonly #rail: HTMLElement;
  readonly #table = createElement(
    "div",
    [
      `holdem-table ${panelFrame} grid flex-1 grid-rows-[auto_1fr_auto] items-center gap-1.5 bg-panel`,
      "px-[clamp(0.75rem,2vw,1.25rem)] py-2 text-center",
      "max-sm:gap-2.5 max-sm:px-2 max-sm:py-3",
      "motion-safe:[&.holdem-table--allin]:animate-[holdem-table-impact_var(--duration-slow)_var(--ease-out)]",
    ].join(" "),
  );
  readonly #opponents = createElement(
    "div",
    "holdem-opponents flex flex-wrap justify-center gap-2.5 max-sm:gap-1.5",
  );
  readonly #streets = createElement(
    "div",
    "holdem-streets inline-flex flex-nowrap items-center gap-0.5 rounded-lg border border-line bg-panel p-[calc(0.25rem-1px)] text-xs leading-none whitespace-nowrap max-sm:gap-2",
  );
  readonly #streetSteps;
  readonly #pot = termButton(
    "table:pot",
    `holdem-pot ${holdemButtons.chipAmount} ${termStyle} ${termTarget} text-h2 leading-tight font-bold tabular-nums text-ink before:text-caution max-sm:mt-3.5 max-sm:text-h3 motion-safe:[&.holdem-pot--pulse]:animate-[holdem-value-pulse_var(--duration-slow)_var(--ease-out)]`,
    "",
    "pot",
  );
  readonly #pots = createElement(
    "div",
    "holdem-pots flex h-6 w-full flex-nowrap items-center justify-center-safe gap-1.5 overflow-x-auto max-sm:gap-2 max-sm:px-1 max-sm:has-[button]:mt-1.5 max-sm:has-[button]:h-11",
  );
  readonly #board = createElement(
    "div",
    "holdem-board grid w-full max-w-92 grid-cols-5 gap-[clamp(0.375rem,1vw,0.75rem)] max-lg:my-1",
  );
  readonly #status = createElement(
    "div",
    "holdem-status min-h-9.5 w-full max-w-92 rounded-2xl border border-line bg-elevated px-4 py-2 text-sm leading-snug font-semibold text-balance [&.holdem-status--settled]:border-positive [&.holdem-status--settled]:bg-positive [&.holdem-status--settled]:text-canvas [&.holdem-status--your-turn]:border-caution [&.holdem-status--your-turn]:bg-caution-surface [&.holdem-status--your-turn]:text-caution motion-safe:[&.holdem-status--settled]:animate-[holdem-status-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
  );
  readonly #player = createElement(
    "div",
    "holdem-player w-full max-w-88 justify-self-center empty:hidden",
  );
  readonly #controls = createElement(
    "div",
    "holdem-controls grid max-h-[104px] min-h-[104px] grid-cols-1 grid-rows-[minmax(0,auto)] content-center *:min-h-0 max-sm:max-h-[98px] max-sm:min-h-[98px]",
  );
  readonly #trackerSlot = createElement(
    "div",
    "holdem-tracker-slot empty:hidden",
    "",
    "tracker-slot",
  );
  readonly #logTitle = createElement("strong", "holdem-log-title block text-sm leading-snug");
  readonly #shortcuts = createElement(
    "p",
    `holdem-shortcuts ${hideInLobby} text-center text-xs/[1.4] text-ink-muted`,
  );
  readonly #history = createElement(
    "ol",
    "holdem-history mt-1.5 grid h-25 content-start gap-0.5 overflow-y-auto pr-0.5 text-xs/[1.4]",
  );
  readonly #overlay = createElement(
    "div",
    "holdem-overlay absolute inset-0 z-1 grid grid-cols-1 place-items-center overflow-auto rounded-2xl bg-ink/35 p-3 backdrop-blur-xs empty:hidden *:max-w-full motion-safe:animate-[holdem-overlay-in_var(--duration-slow)_var(--ease-out)]",
    "",
    "overlay",
  );
  readonly #dialog = createElement(
    "div",
    "holdem-dialog-backdrop fixed inset-0 z-20 grid place-items-center bg-ink/45 p-4 backdrop-blur-xs empty:hidden motion-safe:animate-[holdem-overlay-in_var(--duration-normal)_var(--ease-out)]",
    "",
    "dialog-backdrop",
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
    const { callbacks, isInitiallyMuted = false } = options;
    this.#callbacks = callbacks;
    this.#speed = options.initialSpeed ?? DEFAULT_HOLDEM_SPEED;
    this.#isHintEnabled = options.isHintInitiallyEnabled ?? true;
    this.#isTrackerVisible = options.isTrackerInitiallyVisible ?? true;
    this.#labels = getHoldemLabels(options.locale);
    const { signal } = this.#lifetime;

    const unlock = () => this.#trySound(() => this.#sound.unlock());
    this.#root.addEventListener("pointerdown", unlock, { signal, passive: true });
    this.#root.addEventListener("keydown", unlock, { signal, passive: true });
    const toolbar = createElement(
      "div",
      `holdem-toolbar ${compactRow} border-b border-line pb-2 max-sm:justify-between`,
    );
    this.#picker.setAttribute("role", "group");
    this.#choices = seatCounts.map((count) => {
      const choice = button(
        `seat-count-${count}`,
        "",
        () => {
          this.#playClick();
          callbacks.onSeatCountChange?.(count);
        },
        signal,
        holdemButtons.segment,
      );
      choice.setAttribute("aria-pressed", String(count === (options.initialSeatCount ?? 2)));
      choice.disabled = callbacks.onSeatCountChange === undefined;
      this.#picker.append(choice);

      return { count, choice };
    });
    this.#restart = button(
      "new-match",
      "",
      () => {
        this.#playClick();
        callbacks.onNewMatch();
      },
      signal,
      holdemButtons.secondary,
    );
    this.#speedPicker.setAttribute("role", "group");
    this.#speedChoices = HOLDEM_SPEEDS.map((speed) => {
      const choice = button(
        `speed-${speed}`,
        "",
        () => {
          this.#playClick();
          this.setSpeed(speed);
          callbacks.onSpeedChange?.(speed);
        },
        signal,
        holdemButtons.segment,
      );
      this.#speedPicker.append(choice);

      return { speed, choice };
    });
    this.setSpeed(this.#speed);
    this.#soundToggle = button(
      "sound-toggle",
      "",
      () => {
        const isCurrentlyMuted =
          this.#trySound(() => this.#sound.isMuted()) ??
          this.#soundToggle.getAttribute("aria-pressed") === "false";
        const isMuted = !isCurrentlyMuted;
        this.setMuted(isMuted);

        if (!isMuted) {
          this.#playClick();
        }

        callbacks.onMuteChange?.(isMuted);
      },
      signal,
      preferenceToggle,
    );
    this.#rulesToggle = button(
      "rules-toggle",
      "",
      () => this.#toggleRulesGuide(),
      signal,
      preferenceToggle,
    );
    this.#rulesToggle.setAttribute("aria-haspopup", "dialog");
    this.#rulesToggle.setAttribute("aria-expanded", "false");
    this.#dialog.addEventListener(
      "click",
      (event) => {
        if (event.target === this.#dialog) {
          this.#closeRulesGuide();
        }
      },
      { signal },
    );
    this.#hintToggle = button(
      "hint-toggle",
      "",
      () => {
        this.setHintEnabled(!this.#isHintEnabled);
        callbacks.onHintChange?.(this.#isHintEnabled);
      },
      signal,
      preferenceToggle,
    );
    this.#hintToggle.setAttribute("aria-pressed", String(this.#isHintEnabled));
    this.#trackerToggle = button(
      "tracker-toggle",
      "",
      () => {
        this.setTrackerVisible(!this.#isTrackerVisible);
        callbacks.onTrackerChange?.(this.#isTrackerVisible);
      },
      signal,
      preferenceToggle,
    );
    this.#trackerToggle.setAttribute("aria-pressed", String(this.#isTrackerVisible));
    this.#preferenceShortcuts = new Map([
      ["h", this.#hintToggle],
      ["t", this.#trackerToggle],
      ["m", this.#soundToggle],
    ]);
    this.#prefs.append(
      this.#rulesToggle,
      this.#hintToggle,
      this.#trackerToggle,
      this.#speedPicker,
      this.#soundToggle,
    );
    const badges = createElement(
      "div",
      `holdem-badges ${hideInLobby} ms-auto flex flex-wrap items-center gap-2 font-semibold text-ink-muted max-sm:mx-auto max-sm:text-xs/[1.4]`,
    );
    badges.append(this.#hand, this.#blinds);
    toolbar.append(
      this.#picker,
      this.#restart,
      this.#matchDivider,
      this.#prefs,
      toolbarDivider(),
      badges,
      this.#extra,
    );

    // 대기실이 테이블을 덮을 때는 대기실 내용에 맞춰 높이가 늘어나야 합니다.
    const stage = createElement(
      "div",
      [
        "holdem-stage relative grid flex-1 grid-cols-[minmax(0,1fr)_18rem] gap-3 max-lg:grid-cols-1 max-sm:gap-2.5",
        "has-[.holdem-overlay:not(:empty)]:grid-cols-1",
        "has-[.holdem-overlay:not(:empty)]:*:relative has-[.holdem-overlay:not(:empty)]:*:[grid-area:1/1]",
      ].join(" "),
    );
    const main = createElement("div", "holdem-main flex min-w-0 flex-col gap-2.5 max-sm:gap-2");
    this.#main = main;
    const center = createElement(
      "div",
      "holdem-center grid w-full grid-cols-1 justify-items-center gap-1 self-center",
    );
    const summary = createElement("div", "flex items-center gap-3 max-lg:contents");
    this.#streets.setAttribute("role", "group");
    this.#streetSteps = HOLDEM_STREETS.map((street) => {
      const step = termButton(`street:${street}`, inactiveStreet);
      this.#streets.append(step);

      return { street, step };
    });
    summary.append(this.#streets, this.#pot);
    this.#status.setAttribute("role", "status");
    center.append(summary, this.#pots, this.#board, this.#status);
    this.#table.append(this.#opponents, center, this.#player);

    // 긴 안내 문구를 스크롤할 때도 포커스 링이 잘리지 않도록 안쪽 여백을 둡니다.
    const dock = createElement(
      "div",
      `holdem-action-dock ${panelFrame} ${hideInLobby} shrink-0 overflow-y-auto bg-elevated px-4 py-2 max-sm:p-2.5 group-has-[.holdem-player:empty]/app:has-[.holdem-controls:empty]:hidden`,
    );
    dock.append(this.#controls);
    main.append(this.#table, dock);

    const rail = createElement(
      "aside",
      `holdem-rail ${hideInLobby} flex min-h-0 flex-col gap-2.5 max-sm:gap-2`,
    );
    this.#rail = rail;
    const log = createElement("div", `holdem-log ${panelFrame} bg-elevated p-3 max-sm:p-2.5`);
    log.append(this.#logTitle, this.#history);
    rail.append(this.#trackerSlot, log);
    stage.append(main, rail, this.#overlay);
    this.#root.append(toolbar, stage, this.#shortcuts, this.#dialog);

    const sound = options.sound;
    this.#isSoundOwner = sound === undefined;
    this.#sound = sound ?? new HoldemSoundEngine({ isInitiallyMuted });
    try {
      this.setMuted(isInitiallyMuted);
      this.#applyStaticLabels();
      this.#termTooltip = new HoldemTermTooltip({
        root: this.#root,
        resolve: (key) => this.#resolveTerm(key),
      });
      // 대기실은 테이블 갱신과 무관하게 열리거나 닫힐 수 있습니다.
      this.#overlayObserver = new MutationObserver(() => this.#syncOverlayVisibility());
      this.#overlayObserver.observe(this.#overlay, { childList: true });
      container.append(this.#root);
      this.#syncOverlayVisibility();
      window.addEventListener("keydown", (event) => this.#handleShortcut(event), { signal });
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
   * @param overrides - 새 언어로 표시할 대기 안내를 지정합니다. 생략하면 기존 안내를 유지합니다.
   */
  setLocale(locale: string, overrides?: Pick<HoldemTableRenderOptions, "waitingMessage">): void {
    const nextLabels = getHoldemLabels(locale);

    if (
      this.#lifetime.signal.aborted ||
      (nextLabels.locale === this.#labels.locale &&
        (overrides === undefined ||
          overrides.waitingMessage === this.#lastRender?.options.waitingMessage))
    ) {
      return;
    }

    this.#labels = nextLabels;
    this.#applyStaticLabels();

    if (this.#dialog.childElementCount > 0) {
      this.#toggleRulesGuide(true);
    }

    const amount = this.#controls.querySelector("input")?.value;
    const focusedControl = Array.from(this.#controls.querySelectorAll("button, input")).findIndex(
      (control) => control === document.activeElement,
    );

    this.#renderSnapshot(overrides);

    const slider = this.#controls.querySelector("input");

    if (slider && amount !== undefined) {
      slider.value = amount;
      slider.dispatchEvent(new Event("input"));
    }

    if (focusedControl >= 0) {
      this.#controls
        .querySelectorAll<HTMLElement>("button, input")
        [focusedControl]?.focus({ preventScroll: true });
    }

    this.#termTooltip.refresh();
  }

  /** 핸드가 시작되기 전에도 보이는 문구와 접근성 이름을 현재 언어로 맞춥니다. */
  #applyStaticLabels() {
    const labels = this.#labels;
    this.#root.lang = labels.locale;
    this.#picker.setAttribute("aria-label", labels.seatCount);

    for (const { count, choice } of this.#choices) {
      choice.textContent = labels.seats[count];
    }

    this.#restart.textContent = labels.newMatch;
    this.#speedPicker.setAttribute("aria-label", labels.speed);

    for (const { speed, choice } of this.#speedChoices) {
      choice.textContent = labels.speeds[speed];
    }

    this.#applySoundLabel();
    this.#rulesToggle.textContent = `? ${labels.rules.toggle}`;
    this.#hintToggle.textContent = labels.hint.hintToggle;
    this.#trackerToggle.textContent = labels.hint.trackerToggle;
    this.#streets.setAttribute("aria-label", labels.streetProgress);

    for (const { street, step } of this.#streetSteps) {
      step.textContent = labels.streets[street];
      step.setAttribute("aria-label", labels.streets[street]);
    }

    this.#logTitle.textContent = labels.log;
    this.#shortcuts.textContent = labels.shortcuts;
  }

  /** 컨트롤러에 변경을 알리지 않고 다음 전환부터 적용할 속도를 설정합니다. */
  setSpeed(speed: HoldemSpeed): void {
    this.#speed = speed;
    this.#root.dataset.speed = speed;

    for (const { speed: value, choice } of this.#speedChoices) {
      choice.setAttribute("aria-pressed", String(value === speed));
    }
  }

  /** 컨트롤러에 변경을 알리지 않고 음소거 상태와 버튼 표시를 맞춥니다. */
  setMuted(isMuted: boolean): void {
    if (this.#lifetime.signal.aborted) {
      return;
    }

    this.#trySound(() => this.#sound.setMuted(isMuted));
    this.#soundToggle.setAttribute("aria-pressed", String(!isMuted));
    this.#soundToggle.replaceChildren(soundIcon(isMuted), this.#soundLabel);
    this.#applySoundLabel();
  }

  #applySoundLabel() {
    const isMuted = this.#soundToggle.getAttribute("aria-pressed") === "false";
    this.#soundLabel.textContent = isMuted ? this.#labels.soundOff : this.#labels.soundOn;
  }

  /** 핸드 연출을 반복하지 않고 내 카드 강조 표시와 족보 배지를 켜거나 끕니다. */
  setHintEnabled(isHintEnabled: boolean): void {
    if (this.#lifetime.signal.aborted || this.#isHintEnabled === isHintEnabled) {
      return;
    }

    this.#isHintEnabled = isHintEnabled;
    this.#hintToggle.setAttribute("aria-pressed", String(isHintEnabled));
    this.#renderSnapshot();
  }

  /** 표시 설정이 바뀌면 마지막 핸드를 연출 없이 다시 그립니다. */
  #renderSnapshot(overrides?: Pick<HoldemTableRenderOptions, "waitingMessage">) {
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
    if (this.#lifetime.signal.aborted || this.#isTrackerVisible === isTrackerVisible) {
      return;
    }

    this.#isTrackerVisible = isTrackerVisible;
    this.#trackerToggle.setAttribute("aria-pressed", String(isTrackerVisible));
    this.#renderTracker(this.#lastHint);
    this.#termTooltip.sync();
  }

  /** 음소거 설정을 유지하면서 예약된 효과음을 취소합니다. */
  cancelPendingAudio(): void {
    this.#trySound(() => this.#sound.cancelPending());
  }

  /** 차례가 바뀌어도 유지되는 모드별 툴바 영역을 반환합니다. */
  getToolbarExtraSlot(): HTMLElement {
    return this.#extra;
  }

  /** 대기실을 표시할 영역을 반환합니다. 자식 요소가 있는 동안 테이블 조작을 차단합니다. */
  getStageOverlaySlot(): HTMLElement {
    return this.#overlay;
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

    const { isSoloControlsVisible = true, canStartNewMatch = true } = options;
    const { config, result } = view;
    const labels = this.#labels;
    const lastRender = this.#lastRender;
    const previous = lastRender?.view ?? null;
    const profile = HOLDEM_PACING_PROFILES[this.#speed];
    const isTransitionEnabled = options.isTransitionEnabled ?? true;
    const isNewHandForced = options.isNewHandForced ?? false;
    const isEquivalentSettledRender =
      isTransitionEnabled &&
      !isNewHandForced &&
      previous !== null &&
      previous.result !== null &&
      result !== null &&
      previous.handNumber === view.handNumber &&
      previous.viewerSeatId === view.viewerSeatId &&
      previous.log.length === view.log.length &&
      previous.communityCards.length === view.communityCards.length &&
      previous.pot === view.pot;
    const transition =
      !isTransitionEnabled || isEquivalentSettledRender
        ? neutralTransition
        : describeTableTransition(previous, view, profile, {
            isNewHandForced,
            isReducedMotion: isReducedMotionPreferred(),
          });

    if (!isTransitionEnabled || transition.isNewHand) {
      this.cancelPendingAudio();
    }

    const isLocaleRefresh = lastRender !== null && lastRender.locale !== labels.locale;
    this.#lastRender = { view, legalActions, options, locale: labels.locale };

    this.#picker.hidden = isSoloControlsVisible === false;
    this.#restart.hidden = isSoloControlsVisible === false;
    this.#matchDivider.hidden = this.#restart.hidden;
    this.#restart.disabled = this.#restart.hidden || canStartNewMatch === false;

    for (const { count, choice } of this.#choices) {
      choice.setAttribute("aria-pressed", String(count === view.seats.length));
      choice.disabled = this.#callbacks.onSeatCountChange === undefined || this.#restart.disabled;
    }

    this.#hand.textContent = `${labels.hand} #${view.handNumber}`;
    this.#blinds.textContent = `${labels.blinds} ${config.smallBlind}/${config.bigBlind}`;

    const activeFocusKey =
      document.activeElement instanceof HTMLElement && this.#root.contains(document.activeElement)
        ? document.activeElement.dataset.focusKey
        : undefined;

    const viewerSeat = view.viewerSeatId
      ? view.seats.find(({ id }) => id === view.viewerSeatId)
      : undefined;

    const hasSeatChanges = isEquivalentSettledRender && this.#refreshSettledSeats(previous, view);
    if (!isEquivalentSettledRender) {
      this.#renderTable(view, viewerSeat, previous, transition, options);
    }

    const statusMessage = options.statusMessage ?? tableStatus(view, labels);

    if (this.#status.textContent !== statusMessage) {
      this.#status.textContent = statusMessage;
    }

    // 호스트는 경고만 바뀌어도 새 뷰와 허용 액션을 전달합니다.
    const canPreserveBet =
      !isNewHandForced &&
      result === null &&
      viewerSeat !== undefined &&
      viewerSeat.id === view.actingSeatId &&
      lastRender !== null &&
      previous?.result === null &&
      previous.viewerSeatId === viewerSeat.id &&
      previous.actingSeatId === viewerSeat.id &&
      previous.handNumber === view.handNumber &&
      previous.street === view.street &&
      previous.log.length === view.log.length &&
      previous.pot === view.pot &&
      previous.currentBet === view.currentBet &&
      previous.seats.find(({ id }) => id === viewerSeat.id)?.streetBet === viewerSeat.streetBet &&
      hasSameActions(lastRender.legalActions, legalActions);
    const canPreserveControls =
      !isLocaleRefresh &&
      (canPreserveBet || (isEquivalentSettledRender && !hasSeatChanges)) &&
      lastRender !== null &&
      lastRender.view.matchWinnerId === view.matchWinnerId &&
      lastRender.options.canAdvanceHand === options.canAdvanceHand &&
      lastRender.options.canRematch === options.canRematch &&
      lastRender.options.canReturnToLobby === options.canReturnToLobby &&
      lastRender.options.waitingMessage === options.waitingMessage &&
      lastRender.options.isSoloControlsVisible === options.isSoloControlsVisible &&
      lastRender.options.canStartNewMatch === options.canStartNewMatch;

    if (!canPreserveControls) {
      this.#renderControls(
        view,
        viewerSeat,
        legalActions,
        options,
        transition,
        isEquivalentSettledRender,
      );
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

    if (previous !== null && isTransitionEnabled && !isEquivalentSettledRender) {
      this.#trySound(() => playTransition(this.#sound, transition, profile.cardStaggerMs));
    }
  }

  /** 같은 정산의 보드와 다른 좌석의 연출을 유지하면서 변경된 좌석만 교체합니다. */
  #refreshSettledSeats(previous: SeatTableView, view: SeatTableView) {
    const winningCards = winningCardCodes(view.result);
    let hasChanges = false;
    for (const container of [this.#player, this.#opponents]) {
      const inContainer = (seat: PublicSeatView) =>
        (seat.id === view.viewerSeatId) === (container === this.#player);
      const before = previous.seats.filter(inContainer);
      const after = view.seats.filter(inContainer);
      for (const [index, seat] of after.entries()) {
        const prior = before[index];
        if (prior && hasSameSeat(prior, seat)) {
          continue;
        }
        const node = renderSeat(seat, view, this.#labels, winningCards, neutralTransition);
        node.style.animationName = "none";
        suppressSettlementAnimation(node);
        assignTermFocusKeys(node, "seat");
        const current = container.children[index];
        if (current) {
          current.replaceWith(node);
        } else {
          container.append(node);
        }
        hasChanges = true;
      }
      while (container.childElementCount > after.length) {
        container.lastElementChild?.remove();
        hasChanges = true;
      }
    }
    return hasChanges;
  }

  /** 카드 공개와 승리 강조를 같은 일정에 맞춰 테이블과 행동 기록을 갱신합니다. */
  #renderTable(
    view: SeatTableView,
    viewerSeat: PublicSeatView | undefined,
    previous: SeatTableView | null,
    transition: TableTransition,
    options: HoldemTableRenderOptions,
  ) {
    const { result } = view;
    const isTransitionEnabled = options.isTransitionEnabled ?? true;
    const labels = this.#labels;
    const hint = analyzeHandHint(viewerSeat?.holeCards ?? null, view.communityCards, {
      hasFolded: viewerSeat?.hasFolded,
    });
    this.#lastHint = hint;
    this.#renderTracker(hint);
    const isHintVisible = result === null && this.#isHintEnabled && hint !== null;
    const hintedCards = isHintVisible ? new Set(hint.highlightCards.map(formatCardCode)) : emptySet;
    const handBadge = isHintVisible ? formatHandSummary(hint, labels) : null;
    const handTermKey = isHintVisible ? getHandTermKey(hint) : null;
    const winningCards = winningCardCodes(result);
    this.#opponents.replaceChildren();
    this.#player.replaceChildren();

    for (const seat of view.seats) {
      if (seat === viewerSeat) {
        this.#player.append(
          renderSeat(seat, view, labels, winningCards, transition, {
            hintedCards,
            handBadge,
            handTermKey,
          }),
        );
      } else {
        this.#opponents.append(renderSeat(seat, view, labels, winningCards, transition));
      }
    }

    assignTermFocusKeys(this.#opponents, "seat");
    assignTermFocusKeys(this.#player, "seat");
    this.#renderStreets(
      view.street,
      isTransitionEnabled && previous !== null && previous.street !== view.street,
    );
    this.#pot.textContent = `${labels.pot} ${result?.potAwarded ?? view.pot}`;
    animate(this.#table, "holdem-table--allin", transition.latestAction?.action.type === "all-in");
    animate(this.#pot, "holdem-pot--pulse", transition.hasPotChanged);
    const breakdown = result?.potBreakdown ?? view.sidePots;
    this.#pots.replaceChildren();

    if (breakdown.length > 1) {
      for (const [index, { amount }] of breakdown.entries()) {
        const name = index === 0 ? labels.mainPot : `${labels.sidePot} ${index}`;
        const share = termButton(
          index === 0 ? "table:main-pot" : "table:side-pot",
          `holdem-pot-share ${termStyle} ${termTarget} shrink-0 rounded-full bg-elevated px-2.5 py-0.5 text-xs/[1.4] whitespace-nowrap text-ink-muted focus-visible:outline-offset-[-2px]`,
          `${name} ${amount}`,
        );
        share.dataset.focusKey = `pot-share:${index}`;
        this.#pots.append(share);
      }
    }

    const dealtByIndex = new Map(
      transition.dealtBoardCards.map(({ index, delayMs }) => [index, delayMs]),
    );
    this.#board.replaceChildren();

    for (let index = 0; index < 5; index++) {
      const card = view.communityCards[index];

      if (!card) {
        this.#board.append(
          createElement(
            "span",
            "holdem-empty-card flex aspect-5/7 w-full rounded-md border border-dashed border-line-strong bg-canvas/40",
          ),
        );

        continue;
      }

      const delayMs = dealtByIndex.get(index);
      const code = formatCardCode(card);
      const isWinner = winningCards.has(code);
      const face = createCardElement(card, {
        isWinner,
        presentation:
          delayMs !== undefined ? "deal" : !isWinner && hintedCards.has(code) ? "hint" : undefined,
      });

      if (delayMs !== undefined) {
        face.style.setProperty("--deal-delay", `${delayMs}ms`);
      }

      if (isWinner && transition.settlementDelayMs > 0) {
        face.style.setProperty("--settle-delay", `${transition.settlementDelayMs}ms`);
      }

      this.#board.append(face);
    }

    const isViewerTurn =
      result === null &&
      options.statusMessage == null &&
      view.viewerSeatId !== null &&
      view.viewerSeatId === view.actingSeatId;

    this.#status.classList.toggle("holdem-status--settled", result !== null);
    this.#status.classList.toggle("holdem-status--your-turn", isViewerTurn);
    // 화면을 복원할 때도 승리한 좌석과 카드에 애니메이션이 다시 적용될 수 있습니다.
    this.#status.style.animationName = isTransitionEnabled ? "" : "none";

    if (!isTransitionEnabled && result !== null) {
      suppressSettlementAnimation(this.#root);
    }

    if (transition.settlementDelayMs > 0) {
      this.#status.style.setProperty("--settle-delay", `${transition.settlementDelayMs}ms`);
    } else {
      this.#status.style.removeProperty("--settle-delay");
    }

    this.#renderHistory(view.log, transition.latestAction);
  }

  /**
   * 테이블을 제거하고 예약된 효과음과 입력 처리를 중단합니다.
   *
   * @remarks
   * 테이블이 직접 만든 효과음 재생기만 해제합니다.
   *
   * @throws 한 단계만 실패하면 모든 정리를 시도한 뒤 원래 오류를 동기적으로 던집니다.
   * @throws `AggregateError` 여러 단계가 실패하면 모든 오류를 발생 순서대로 담아 던집니다.
   */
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
    cleanup(() => this.#turnShortcuts.clear());
    cleanup(() => this.#lifetime.abort());
    cleanup(() => this.#overlayObserver?.disconnect());
    cleanup(() => this.#termTooltip?.dispose());
    cleanup(() => this.#dialogAbort?.abort());
    cleanup(() => this.#dialog.replaceChildren());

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
    this.#rail.inert = hasOverlay;

    if (hasOverlay) {
      this.#termTooltip.hide();
    }
  }

  /** 테이블에서 확인할 수 있는 용어의 설명과 족보별 예시를 반환합니다. */
  #resolveTerm(key: string): HoldemTooltipContent | null {
    const { terms } = this.#labels;

    if (
      this.#dialog.childElementCount > 0 ||
      this.#overlay.childElementCount > 0 ||
      !hasOwnKey(terms, key)
    ) {
      return null;
    }

    const entry = terms[key];
    const example = HOLDEM_HAND_EXAMPLES.find(({ category }) => key === `category:${category}`);

    return example ? { ...entry, example } : entry;
  }

  /** 차례가 바뀌어도 포커스와 고정한 용어 설명을 원래 단계에 유지합니다. */
  #renderStreets(street: Street, hasChanged: boolean) {
    const activeIndex = HOLDEM_STREETS.indexOf(street);

    for (const [index, { step }] of this.#streetSteps.entries()) {
      if (index === activeIndex) {
        step.className = activeStreet;
        step.dataset.testid = "holdem-street";
        step.setAttribute("aria-current", "step");
        animate(step, "holdem-street--changed", hasChanged);
      } else {
        const colors =
          index < activeIndex
            ? "text-ink decoration-ink-muted/60"
            : "text-ink-muted decoration-ink-muted/50";
        step.className = `${inactiveStreet} ${colors}`;
        delete step.dataset.testid;
        step.removeAttribute("aria-current");
      }
    }
  }

  /** 현재 차례에 허용된 액션과 단축키만 활성화합니다. */
  #renderControls(
    view: SeatTableView,
    viewerSeat: PublicSeatView | undefined,
    legalActions: LegalActions,
    options: HoldemTableRenderOptions,
    transition: TableTransition,
    isEquivalentSettledRender: boolean,
  ) {
    this.#turn.abort();
    this.#turnShortcuts.clear();
    this.#turn = new AbortController();

    if (view.viewerSeatId === null) {
      this.#controls.replaceChildren();

      return;
    }

    const { result, matchWinnerId, seats, actingSeatId } = view;

    if (result) {
      const { summary, actions } =
        matchWinnerId === null
          ? this.#settledDock(seats, result, viewerSeat, options)
          : this.#matchOverDock(view, matchWinnerId, options);
      const currentSummary = isEquivalentSettledRender
        ? this.#controls.querySelector<HTMLElement>(
            matchWinnerId === null ? ".holdem-hand-summary" : ".holdem-match-summary",
          )
        : null;

      // 결과 요약을 다시 삽입하면 애니메이션이 끊기므로 버튼이나 대기 문구만 교체합니다.
      if (currentSummary) {
        if (currentSummary.textContent !== summary.textContent) {
          currentSummary.textContent = summary.textContent;
          currentSummary.title = summary.title;
        }

        currentSummary.nextElementSibling?.replaceWith(actions);

        return;
      }

      if (transition.settlementDelayMs > 0 && (options.isTransitionEnabled ?? true)) {
        summary.classList.add(
          "motion-safe:animate-[holdem-status-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
        );
        summary.style.setProperty("--settle-delay", `${transition.settlementDelayMs}ms`);
      }

      const name = matchWinnerId === null ? "holdem-settled-dock" : "holdem-match-over";
      const dock = createElement("div", `${name} grid grid-cols-1 gap-2`);
      dock.append(summary, actions);
      this.#controls.replaceChildren(dock);

      return;
    }

    const labels = this.#labels;
    const { signal } = this.#turn;

    if (view.viewerSeatId === actingSeatId) {
      const { element, shortcuts }: RenderedActions = renderActions(
        view,
        legalActions,
        labels,
        (action) => this.#callbacks.onAction(action),
        this.#playClick,
        signal,
      );
      this.#controls.replaceChildren(element);

      for (const [key, control] of Object.entries(shortcuts)) {
        this.#turnShortcuts.set(key, control);
      }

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
        status.append(this.#rematchButton(labels.playAgain, holdemButtons.secondary));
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

  /** 매치 결과와 함께 플레이어에게 허용된 재경기 및 대기실 복귀 버튼을 표시합니다. */
  #matchOverDock(view: SeatTableView, matchWinnerId: string, options: HoldemTableRenderOptions) {
    const { seats } = view;
    const {
      isSoloControlsVisible = true,
      canRematch = options.canStartNewMatch ?? true,
      canReturnToLobby = false,
      waitingMessage,
    } = options;
    const labels = this.#labels;
    const { signal } = this.#turn;
    const hasViewerWon = matchWinnerId === view.viewerSeatId;
    const winnerName = seats.find(({ id }) => id === matchWinnerId)?.name ?? matchWinnerId;
    const title = hasViewerWon ? labels.matchVictory : `${winnerName}${labels.wonMatchSuffix}`;
    const summary = createElement(
      "p",
      `holdem-match-summary text-center text-sm leading-snug font-semibold ${hasViewerWon ? "text-positive" : "text-ink"}`,
      `${title} (${view.handNumber}${labels.handsPlayedSuffix})`,
      "match-summary",
    );
    const row = createElement("div", "flex flex-wrap items-center justify-center gap-2");

    if (canRematch) {
      const rematch = this.#rematchButton(
        isSoloControlsVisible ? labels.playAgain : labels.rematch,
        `${holdemButtons.primary} flex-1`,
      );
      row.append(rematch);
      this.#bindNextShortcuts(rematch);
    }

    const { onReturnToLobby } = this.#callbacks;

    if (canReturnToLobby && onReturnToLobby) {
      row.append(
        button(
          "match-lobby",
          labels.p2p.returnToLobby,
          () => {
            this.#playClick();
            onReturnToLobby();
          },
          signal,
          `${holdemButtons.secondary} flex-1`,
        ),
      );
    }

    if (!canRematch && !canReturnToLobby) {
      row.append(
        createElement(
          "p",
          dockStatus,
          waitingMessage ?? labels.p2p.waitingForRematch,
          "dock-status",
        ),
      );
    }

    return { summary, actions: row };
  }

  /** 싱글플레이에서 탈락 직후 재경기를 선택할 수 있어도 다음 핸드 단축키를 유지합니다. */
  #settledDock(
    seats: readonly PublicSeatView[],
    result: HandResult,
    viewerSeat: PublicSeatView | undefined,
    options: HoldemTableRenderOptions,
  ) {
    const {
      isSoloControlsVisible = true,
      canAdvanceHand = true,
      canStartNewMatch = true,
      waitingMessage,
    } = options;
    const labels = this.#labels;
    const { signal } = this.#turn;
    const winners = describeWinners(seats, result, labels);
    const summary =
      result.reason === "fold"
        ? `${winners.map(({ description }) => description).join(", ")} - ${labels.wonByFold} (+${result.potAwarded})`
        : winners.map(({ description, payout }) => `${description} +${payout}`).join(", ");
    const isViewerEliminated = isSoloControlsVisible && viewerSeat?.stack === 0;
    const message = isViewerEliminated ? `${labels.eliminatedNotice} ${summary}` : summary;
    const handSummary = createElement(
      "p",
      "holdem-hand-summary truncate text-center text-xs/[1.4] text-ink-muted",
      message,
      "hand-summary",
    );
    handSummary.title = message;

    if (!canAdvanceHand) {
      const actions = createElement(
        "p",
        dockStatus,
        waitingMessage ?? labels.p2p.waitingForNextHand,
        "dock-status",
      );

      return { summary: handSummary, actions };
    }

    const canReplay = isViewerEliminated && canStartNewMatch;
    const nextHand = button(
      "next-hand",
      labels.nextHand,
      () => {
        this.#playClick();
        this.#callbacks.onNextHand();
      },
      signal,
      canReplay ? `${holdemButtons.secondary} flex-1` : `${holdemButtons.primary} w-full`,
    );
    this.#bindNextShortcuts(nextHand);

    if (canReplay) {
      const row = createElement("div", "flex flex-wrap items-center gap-2");
      row.append(
        this.#rematchButton(labels.playAgain, `${holdemButtons.primary} flex-1`),
        nextHand,
      );

      return { summary: handSummary, actions: row };
    }

    return { summary: handSummary, actions: nextHand };
  }

  #rematchButton(label: string, classes: string) {
    return button(
      "rematch",
      label,
      () => {
        this.#playClick();
        (this.#callbacks.onRematch ?? this.#callbacks.onNewMatch)();
      },
      this.#turn.signal,
      classes,
    );
  }

  /** 매치가 끝나면 다음 핸드 단축키로 재경기를 요청할 수 있습니다. */
  #bindNextShortcuts(control: HTMLButtonElement) {
    this.#turnShortcuts.set("n", control);
    this.#turnShortcuts.set("enter", control);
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

  /** 차례나 대기실 상태가 바뀌어도 규칙 가이드를 독립적으로 열고 닫습니다. */
  #toggleRulesGuide(isOpening = this.#dialog.childElementCount === 0) {
    if (!isOpening) {
      this.#closeRulesGuide();

      return;
    }

    const selectedIndex = Array.from(this.#dialog.querySelectorAll('[role="tab"]')).findIndex(
      (tab) => tab.getAttribute("aria-selected") === "true",
    );
    const active = document.activeElement;
    const focusedRole = this.#dialog.contains(active) ? active?.getAttribute("role") : null;
    this.#termTooltip.hide();
    this.#dialogAbort?.abort();
    this.#dialogAbort = new AbortController();
    const guide = renderRulesGuide(
      this.#labels,
      () => this.#closeRulesGuide(),
      this.#dialogAbort.signal,
    );
    const tab = guide.querySelectorAll<HTMLButtonElement>('[role="tab"]')[selectedIndex];

    if (selectedIndex > 0) {
      tab?.click();
    }

    this.#dialog.replaceChildren(guide);
    this.#rulesToggle.setAttribute("aria-expanded", "true");

    if (focusedRole === "tabpanel") {
      guide.querySelector<HTMLElement>('[role="tabpanel"]')?.focus();
    } else if (focusedRole === "tab" && tab) {
      tab.focus();
    } else {
      guide.querySelector("button")?.focus();
    }
  }

  /** 규칙 가이드를 닫고 툴바의 규칙 버튼으로 포커스를 돌려줍니다. */
  #closeRulesGuide() {
    this.#dialogAbort?.abort();
    this.#dialogAbort = undefined;
    this.#dialog.replaceChildren();
    this.#rulesToggle.setAttribute("aria-expanded", "false");
    this.#rulesToggle.focus();
  }

  /** 규칙 가이드가 열려 있는 동안 Tab과 Shift+Tab으로 가이드 안에서만 이동합니다. */
  #wrapGuideFocus(event: KeyboardEvent) {
    const first = this.#dialog.querySelector("button");
    const last = this.#dialog.querySelector<HTMLElement>('[role="tabpanel"]');

    if (document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  /** 규칙 가이드가 열려 있으면 대기실과 테이블의 단축키를 차단합니다. */
  #handleShortcut(event: KeyboardEvent) {
    if (
      event.defaultPrevented ||
      (event.repeat && event.key !== "Tab") ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }

    if (event.key === "?" && !isInputField(event.target) && !isInputField(document.activeElement)) {
      event.preventDefault();
      this.#toggleRulesGuide();

      return;
    }

    if (this.#dialog.childElementCount > 0) {
      if (event.key === "Escape") {
        event.preventDefault();
        this.#closeRulesGuide();
      } else if (event.key === "Tab") {
        this.#wrapGuideFocus(event);
      }

      return;
    }

    const { activeElement } = document;
    const isTermShortcut =
      event.key.length === 1 &&
      event.key !== " " &&
      this.#root.contains(activeElement) &&
      activeElement?.matches("button[data-term]:not([data-term-mode='hover'])");

    if (
      this.#overlay.childElementCount > 0 ||
      (!isTermShortcut && (isKeyboardOwner(event.target) || isKeyboardOwner(activeElement)))
    ) {
      return;
    }

    const key = event.key.toLowerCase();
    const action = this.#preferenceShortcuts.get(key) ?? this.#turnShortcuts.get(key);

    if (action && action.disabled === false) {
      event.preventDefault();
      action.click();
    }
  }

  /** 트래커를 다시 켜면 가장 최근에 분석한 패를 표시합니다. */
  #renderTracker(hint: HandHint | null) {
    if (this.#isTrackerVisible) {
      this.#trackerSlot.replaceChildren(renderDeckTracker(hint, this.#labels));
      assignTermFocusKeys(this.#trackerSlot, "tracker");
    } else {
      this.#trackerSlot.replaceChildren();
    }
  }

  /** 최근 액션을 최대 12개까지 표시하고 각 액션에 진행 단계와 칩 금액을 덧붙입니다. */
  #renderHistory(log: SeatTableView["log"], latestAction: ActionLogEntry | null) {
    const labels = this.#labels;
    this.#history.replaceChildren();

    if (log.length === 0) {
      this.#history.append(
        createElement("li", "holdem-empty-log truncate text-ink-muted", labels.emptyLog),
      );
    }

    for (const [index, entry] of log.slice(-12).reverse().entries()) {
      const entryStyle =
        index === 0 && latestAction !== null
          ? "holdem-entry--latest font-semibold text-ink motion-safe:animate-[holdem-entry-in_var(--duration-normal)_var(--ease-out)]"
          : "text-ink-muted";
      const line = createElement(
        "li",
        `holdem-entry grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-baseline gap-1 whitespace-nowrap ${entryStyle}`,
      );
      const street = createElement(
        "span",
        "holdem-log-street truncate",
        labels.streets[entry.street],
      );
      street.dataset.term = `street:${entry.street}`;
      street.dataset.focusKey = `history:${index}`;
      street.dataset.termMode = "hover";
      line.append(
        street,
        createElement("span", "holdem-name truncate", entry.actorName),
        createElement("span", "holdem-decision shrink-0", formatDecisionText(entry, labels)),
      );
      this.#history.append(line);
    }
  }
}
