// cspell:words allin haspopup preflop prefs
import { HoldemSoundEngine, type HoldemSoundPlayer } from "../audio/holdem-sound-engine.ts";
import { HOLDEM_HAND_EXAMPLE_BY_CATEGORY } from "../constants/hand-examples.ts";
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
import { createCardElement } from "./create-card-element.ts";
import { createElement } from "./create-element.ts";
import { describeTableTransition, type TableTransition } from "./describe-table-transition.ts";
import { formatCardCode } from "./format-card-code.ts";
import { formatDecisionText } from "./format-decision-text.ts";
import { formatHandSummary } from "./format-hand-summary.ts";
import { getHoldemLabels, type HoldemLabels, type HoldemTermKey } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";
import { HoldemTermTooltip, type HoldemTooltipContent } from "./holdem-term-tooltip.ts";
import { renderActions, type RenderedActions } from "./render-actions.ts";
import { renderDeckTracker } from "./render-deck-tracker.ts";
import { renderRulesGuide } from "./render-rules-guide.ts";
import { renderSeat } from "./render-seat.ts";

import "./holdem.css";

/** Decisions sent to the controller that owns the match. */
export interface HoldemTableUiCallbacks {
  /** Submits a decision for the active seat. */
  readonly onAction: (action: PlayerAction) => void;
  /** Requests the next hand after settlement. */
  readonly onNextHand: () => void;
  /** Starts a fresh match with the current seat count. */
  readonly onNewMatch: () => void;
  /** Requests a replay after elimination or match end. Defaults to onNewMatch. */
  readonly onRematch?: () => void;
  /** Returns a multiplayer host to the lobby after a match. */
  readonly onReturnToLobby?: () => void;
  /** Requests a new solo match with the selected number of seats. */
  readonly onSeatCountChange?: (seatCount: 2 | 4 | 6) => void;
  /** Reports a speed selected on the toolbar. */
  readonly onSpeedChange?: (speed: HoldemSpeed) => void;
  /** Reports a mute change made by button or shortcut. */
  readonly onMuteChange?: (muted: boolean) => void;
  /** Reports a change to the viewer's card highlights and hand badge. */
  readonly onHintChange?: (enabled: boolean) => void;
  /** Reports a change to deck tracker visibility. */
  readonly onTrackerChange?: (visible: boolean) => void;
}

/** Initial table preferences, playback and controller callbacks. */
export interface HoldemTableUiOptions {
  /** @defaultValue `"en"` */
  readonly locale?: string;
  /** @defaultValue `2` */
  readonly initialSeatCount?: 2 | 4 | 6;
  /** @defaultValue `"normal"` */
  readonly initialSpeed?: HoldemSpeed;
  /** @defaultValue `false` */
  readonly initialMuted?: boolean;
  /** @defaultValue `true` */
  readonly initialHintEnabled?: boolean;
  /** @defaultValue `true` */
  readonly initialTrackerVisible?: boolean;
  /** The caller owns an injected player. Otherwise the table creates and disposes its own. */
  readonly sound?: HoldemSoundPlayer;
  /** Receives the viewer's decisions and preference changes. */
  readonly callbacks: HoldemTableUiCallbacks;
}

/** Permissions and status supplied by the controller for the current view. */
export interface HoldemTableRenderOptions {
  /** @defaultValue `true` */
  readonly canAdvanceHand?: boolean;
  /** @defaultValue `true` */
  readonly canStartNewMatch?: boolean;
  /** @defaultValue The value of canStartNewMatch. */
  readonly canRematch?: boolean;
  /** @defaultValue `false` */
  readonly canReturnToLobby?: boolean;
  /** Overrides the dock's waiting message when no player is acting. */
  readonly waitingMessage?: string | null;
  /** @defaultValue The status derived from the current table view. */
  readonly statusMessage?: string | null;
  /** @defaultValue `true` */
  readonly showSoloControls?: boolean;
  /** Treats this render as a fresh hand even when hand metadata matches the previous view. */
  readonly forceNewHand?: boolean;
  /** Updates the displayed view without replaying transition animations or audio cues. */
  readonly suppressTransition?: boolean;
}

const neutralTransition: TableTransition = {
  isNewHand: false,
  isSameHand: true,
  dealtBoardCards: [],
  isAllInRunout: false,
  settlementDelayMs: 0,
  latestAction: null,
  potChanged: false,
  changedStackSeatIds: [],
  isViewerTurnStart: false,
  isSettledNow: false,
  isViewerWinner: false,
};

const seatCounts: readonly (2 | 4 | 6)[] = [2, 4, 6];
const STREET_ORDER: readonly Street[] = ["preflop", "flop", "turn", "river", "showdown"];
const emptySet: ReadonlySet<string> = new Set();

const compactRow = "flex flex-wrap items-center gap-2 max-sm:gap-1.5";
const toolbarBadge = "rounded-pill bg-panel px-2 py-[0.35rem]";
const preferenceToggle = `${holdemButtons.base} inline-flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-md border border-control bg-elevated px-2 font-semibold text-ink-muted aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-canvas`;
const termStyle =
  "cursor-help underline decoration-ink-muted/60 decoration-dotted underline-offset-[2px]";
const activeStreet =
  "holdem-street cursor-help rounded-pill bg-ink px-2 py-1 font-semibold text-canvas max-sm:px-1.5 motion-safe:[&.holdem-street--changed]:animate-[holdem-value-pulse_var(--duration-slow)_var(--ease-out)]";
// Reserve the active step's padding and semibold label width so adjacent steps stay put.
const inactiveStreet =
  "mx-0.5 cursor-help rounded-pill px-1.5 py-1 font-medium underline decoration-dotted underline-offset-[2px] after:invisible after:block after:h-0 after:font-semibold after:content-[attr(aria-label)] max-sm:px-1";
const panelFrame = "rounded-lg border border-line-strong";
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

/** Narrows external term keys against the table's own localized data and examples. */
function hasOwnKey<T extends object>(record: T, key: string): key is keyof T & string {
  return Object.hasOwn(record, key);
}

/** Leaves activation to the table's delegated tooltip controller. */
function termButton(key: HoldemTermKey, classes: string, text = "", testId?: string) {
  const trigger = createElement("button", classes, text, testId);
  trigger.type = "button";
  trigger.dataset.term = key;
  return trigger;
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

function soundIcon(muted: boolean) {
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
  const indicator = muted ? "M3 3L21 21" : "M15 8Q19 12 15 16M18 5Q25 12 18 19";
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

/** Restarts a CSS animation even when consecutive turns trigger the same effect. */
function animate(node: HTMLElement, name: string, isActive: boolean) {
  if (isActive && node.classList.contains(name)) {
    node.classList.remove(name);
    node.getBoundingClientRect();
  }
  node.classList.toggle(name, isActive);
}

/** Keeps the winner names and revealed categories consistent across the table and dock. */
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

/** Distinguishes tied pots from separate wins in a multi-pot showdown. */
function tableStatus(view: SeatTableView, labels: HoldemLabels) {
  const { result, matchWinnerId, actingSeatId, seats } = view;
  if (result) {
    const split = result.potBreakdown.some(({ winners }) => winners.length > 1);
    const summaries = describeWinners(seats, result, labels).map(({ description }) => description);
    const title = split ? labels.splitPot : labels.winner;
    const end = matchWinnerId === null ? "" : `${labels.matchOver} / `;
    return `${end}${title} - ${summaries.join(", ")}`;
  }

  const actor = seats.find(({ id }) => id === actingSeatId);
  if (actor === undefined) {
    return "";
  }
  return actor.id === view.viewerSeatId ? labels.yourTurn : `${labels.toAct} - ${actor.name}`;
}

/** Schedules sounds from the same reveal times used by the rendered cards. */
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
  for (const { delayMs } of transition.dealtBoardCards) {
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

/** Leaves keyboard input to the focused control or toolbar extension. */
function ownsKeyboard(target: EventTarget | null) {
  return (
    isInputField(target) ||
    (target instanceof Element && Boolean(target.closest("button, a, .holdem-toolbar-extra")))
  );
}

/** Displays a projected table and keeps controller slots mounted between turns. */
export class HoldemTableUi {
  readonly #lifetime = new AbortController();
  #turn = new AbortController();
  #dialogAbort?: AbortController;
  readonly #turnShortcuts = new Map<string, HTMLButtonElement>();
  readonly #labels: HoldemLabels;
  readonly #callbacks: HoldemTableUiCallbacks;
  readonly #sound: HoldemSoundPlayer;
  readonly #ownsSound: boolean;
  #speed: HoldemSpeed;
  #hintEnabled: boolean;
  #trackerVisible: boolean;
  #lastHint: HandHint | null = null;
  #lastRender: {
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
  readonly #hintToggle: HTMLButtonElement;
  readonly #trackerToggle: HTMLButtonElement;
  readonly #preferenceShortcuts: ReadonlyMap<string, HTMLButtonElement>;
  readonly #badges = createElement(
    "div",
    `holdem-badges ${hideInLobby} ms-auto flex flex-wrap items-center gap-2 font-semibold text-ink-muted max-sm:mx-auto max-sm:text-xs/[1.4]`,
  );
  readonly #extra = createElement(
    "div",
    `holdem-toolbar-extra ${compactRow} max-w-full justify-between empty:hidden has-[>:nth-child(2)]:flex-auto max-sm:flex-auto`,
    "",
    "toolbar-extra",
  );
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
  readonly #streetSteps;
  readonly #pot = termButton(
    "table:pot",
    `holdem-pot ${holdemButtons.chipAmount} ${termStyle} text-h2 leading-tight font-bold tabular-nums text-ink before:text-caution max-sm:text-h3 motion-safe:[&.holdem-pot--pulse]:animate-[holdem-value-pulse_var(--duration-slow)_var(--ease-out)]`,
    "",
    "pot",
  );
  readonly #pots = createElement(
    "div",
    "holdem-pots flex h-6 w-full flex-nowrap items-center justify-center gap-1.5 overflow-x-auto",
  );
  readonly #board = createElement(
    "div",
    "holdem-board grid w-full max-w-92 grid-cols-5 gap-[clamp(0.375rem,1vw,0.75rem)] max-lg:my-1",
  );
  readonly #status = createElement(
    "div",
    "holdem-status min-h-9.5 w-full max-w-92 rounded-lg border border-line bg-elevated px-4 py-2 text-sm leading-snug font-semibold text-balance [&.holdem-status--settled]:border-positive [&.holdem-status--settled]:bg-positive [&.holdem-status--settled]:text-canvas [&.holdem-status--your-turn]:border-caution [&.holdem-status--your-turn]:bg-caution-surface [&.holdem-status--your-turn]:text-caution motion-safe:[&.holdem-status--settled]:animate-[holdem-status-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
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
  readonly #history = createElement(
    "ol",
    "holdem-history mt-1.5 grid h-25 content-start gap-0.5 overflow-y-auto pr-0.5 text-xs/[1.4]",
  );
  readonly #overlay = createElement(
    "div",
    "holdem-overlay absolute inset-0 z-1 grid grid-cols-1 place-items-center overflow-auto rounded-lg bg-ink/35 p-3 backdrop-blur-xs empty:hidden *:max-w-full motion-safe:animate-[holdem-overlay-in_var(--duration-slow)_var(--ease-out)]",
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

  /** Mounts the table and registers shortcuts until disposal. */
  constructor(container: HTMLElement, options: HoldemTableUiOptions) {
    const { callbacks, initialMuted = false } = options;
    this.#callbacks = callbacks;
    this.#ownsSound = options.sound === undefined;
    this.#sound = options.sound ?? new HoldemSoundEngine({ initialMuted });
    this.#speed = options.initialSpeed ?? DEFAULT_HOLDEM_SPEED;
    this.#hintEnabled = options.initialHintEnabled ?? true;
    this.#trackerVisible = options.initialTrackerVisible ?? true;
    this.#labels = getHoldemLabels(options.locale);
    const labels = this.#labels;
    const { signal } = this.#lifetime;

    this.#root.lang = labels.locale;
    const unlock = () => this.#trySound(() => this.#sound.unlock());
    this.#root.addEventListener("pointerdown", unlock, { signal, passive: true });
    this.#root.addEventListener("keydown", unlock, { signal, passive: true });
    const toolbar = createElement(
      "div",
      `holdem-toolbar ${compactRow} border-b border-line pb-2 max-sm:justify-between`,
    );
    this.#picker.setAttribute("role", "group");
    this.#picker.setAttribute("aria-label", labels.seatCount);
    this.#choices = seatCounts.map((count) => {
      const choice = button(
        `seat-count-${count}`,
        labels.seats[count],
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
      labels.newMatch,
      () => {
        this.#playClick();
        callbacks.onNewMatch();
      },
      signal,
      holdemButtons.secondary,
    );
    this.#speedPicker.setAttribute("role", "group");
    this.#speedPicker.setAttribute("aria-label", labels.speed);
    this.#speedChoices = HOLDEM_SPEEDS.map((speed) => {
      const choice = button(
        `speed-${speed}`,
        labels.speeds[speed],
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
        const isMuted =
          this.#trySound(() => this.#sound.isMuted()) ??
          this.#soundToggle.getAttribute("aria-pressed") === "false";
        const muted = isMuted === false;
        this.setMuted(muted);
        if (muted === false) {
          this.#playClick();
        }
        callbacks.onMuteChange?.(muted);
      },
      signal,
      preferenceToggle,
    );
    this.setMuted(initialMuted);
    this.#rulesToggle = button(
      "rules-toggle",
      `? ${labels.rules.toggle}`,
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
      labels.hint.hintToggle,
      () => {
        this.setHintEnabled(!this.#hintEnabled);
        callbacks.onHintChange?.(this.#hintEnabled);
      },
      signal,
      preferenceToggle,
    );
    this.#hintToggle.setAttribute("aria-pressed", String(this.#hintEnabled));
    this.#trackerToggle = button(
      "tracker-toggle",
      labels.hint.trackerToggle,
      () => {
        this.setTrackerVisible(!this.#trackerVisible);
        callbacks.onTrackerChange?.(this.#trackerVisible);
      },
      signal,
      preferenceToggle,
    );
    this.#trackerToggle.setAttribute("aria-pressed", String(this.#trackerVisible));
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
    toolbar.append(
      this.#picker,
      this.#restart,
      this.#matchDivider,
      this.#prefs,
      toolbarDivider(),
      this.#badges,
      this.#extra,
    );

    // The overlay content sets the stage height while the table stays behind it.
    const stage = createElement(
      "div",
      [
        "holdem-stage relative grid flex-1 grid-cols-[minmax(0,1fr)_18rem] gap-3 max-lg:grid-cols-1 max-sm:gap-2.5",
        "has-[.holdem-overlay:not(:empty)]:grid-cols-1",
        "has-[.holdem-overlay:not(:empty)]:*:relative has-[.holdem-overlay:not(:empty)]:*:[grid-area:1/1]",
      ].join(" "),
    );
    const main = createElement("div", "holdem-main flex min-w-0 flex-col gap-2.5 max-sm:gap-2");
    const center = createElement(
      "div",
      "holdem-center grid w-full grid-cols-1 justify-items-center gap-1 self-center",
    );
    const summary = createElement("div", "flex items-center gap-3 max-lg:contents");
    const streets = createElement(
      "div",
      "holdem-streets inline-flex flex-nowrap items-center gap-0.5 rounded-pill border border-line bg-panel px-1 py-0.5 text-xs leading-none whitespace-nowrap max-sm:gap-0",
    );
    streets.setAttribute("role", "group");
    streets.setAttribute("aria-label", labels.streetProgress);
    this.#streetSteps = STREET_ORDER.map((street) => {
      const step = termButton(`street:${street}`, inactiveStreet, labels.streets[street]);
      step.setAttribute("aria-label", labels.streets[street]);
      streets.append(step);
      return step;
    });
    summary.append(streets, this.#pot);
    this.#status.setAttribute("role", "status");
    center.append(summary, this.#pots, this.#board, this.#status);
    this.#table.append(this.#opponents, center, this.#player);

    // Scroll long messages at the padded edge so focus rings fit around the controls.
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
    const log = createElement("div", `holdem-log ${panelFrame} bg-elevated p-3 max-sm:p-2.5`);
    log.append(
      createElement("strong", "holdem-log-title block text-sm leading-snug", labels.log),
      this.#history,
    );
    rail.append(this.#trackerSlot, log);
    stage.append(main, rail, this.#overlay);
    this.#root.append(
      toolbar,
      stage,
      createElement(
        "p",
        `holdem-shortcuts ${hideInLobby} text-center text-xs/[1.4] text-ink-muted`,
        labels.shortcuts,
      ),
      this.#dialog,
    );

    this.#termTooltip = new HoldemTermTooltip({
      root: this.#root,
      resolve: (key) => this.#resolveTerm(key),
    });
    // The room owns the overlay's children and can replace them between table renders.
    const overlayObserver = new MutationObserver(() => {
      if (this.#overlay.childElementCount > 0) {
        this.#termTooltip.hide();
      }
    });
    overlayObserver.observe(this.#overlay, { childList: true });
    signal.addEventListener("abort", () => overlayObserver.disconnect());
    container.append(this.#root);
    window.addEventListener("keydown", (event) => this.#handleShortcut(event), { signal });
  }

  /** Selects the pacing for future transitions without notifying the controller. */
  setSpeed(speed: HoldemSpeed): void {
    this.#speed = speed;
    this.#root.dataset.speed = speed;
    for (const { speed: value, choice } of this.#speedChoices) {
      choice.setAttribute("aria-pressed", String(value === speed));
    }
  }

  /** Synchronizes playback and the sound control without emitting a user change. */
  setMuted(muted: boolean): void {
    if (this.#lifetime.signal.aborted) {
      return;
    }
    this.#trySound(() => this.#sound.setMuted(muted));
    const label = muted ? this.#labels.soundOff : this.#labels.soundOn;
    this.#soundToggle.setAttribute("aria-pressed", String(muted === false));
    this.#soundToggle.replaceChildren(
      soundIcon(muted),
      createElement("span", "holdem-sound-label", label),
    );
  }

  /** Updates viewer highlights and the badge without replaying the hand. */
  setHintEnabled(enabled: boolean): void {
    if (this.#lifetime.signal.aborted || this.#hintEnabled === enabled) {
      return;
    }
    this.#hintEnabled = enabled;
    this.#hintToggle.setAttribute("aria-pressed", String(enabled));
    if (this.#lastRender) {
      const { view, legalActions, options } = this.#lastRender;
      this.render(view, legalActions, {
        ...options,
        forceNewHand: false,
        suppressTransition: true,
      });
    }
  }

  /** Shows or hides the latest viewer analysis independently of the table. */
  setTrackerVisible(visible: boolean): void {
    if (this.#lifetime.signal.aborted || this.#trackerVisible === visible) {
      return;
    }
    this.#trackerVisible = visible;
    this.#trackerToggle.setAttribute("aria-pressed", String(visible));
    this.#renderTracker(this.#lastHint);
  }

  /** Silences scheduled audio cues without mutating the mute setting. */
  cancelPendingAudio(): void {
    this.#trySound(() => this.#sound.cancelPending());
  }

  /** Returns the persistent slot for mode controls. */
  getToolbarExtraSlot(): HTMLElement {
    return this.#extra;
  }

  /** Returns the overlay slot whose children suspend table shortcuts. */
  getStageOverlaySlot(): HTMLElement {
    return this.#overlay;
  }

  /** Replaces the previous turn with the viewer's cards and legal decisions. */
  render(
    view: SeatTableView,
    legalActions: LegalActions,
    options: HoldemTableRenderOptions = {},
  ): void {
    if (this.#lifetime.signal.aborted) {
      return;
    }

    const { showSoloControls = true, canStartNewMatch = true } = options;
    const { config, result } = view;
    const labels = this.#labels;
    const lastRender = this.#lastRender;
    const previous = lastRender?.view ?? null;
    const profile = HOLDEM_PACING_PROFILES[this.#speed];
    const suppressTransition = options.suppressTransition === true;
    const transition = suppressTransition
      ? neutralTransition
      : describeTableTransition(previous, view, profile, { forceNewHand: options.forceNewHand });
    if (suppressTransition || transition.isNewHand) {
      this.cancelPendingAudio();
    }
    this.#lastRender = { view, legalActions, options };
    const dealtByIndex = new Map(
      transition.dealtBoardCards.map(({ index, delayMs }) => [index, delayMs]),
    );

    this.#picker.hidden = showSoloControls === false;
    this.#restart.hidden = showSoloControls === false;
    this.#matchDivider.hidden = this.#restart.hidden;
    this.#restart.disabled = this.#restart.hidden || canStartNewMatch === false;
    for (const { count, choice } of this.#choices) {
      choice.setAttribute("aria-pressed", String(count === view.seats.length));
      choice.disabled = this.#callbacks.onSeatCountChange === undefined || this.#restart.disabled;
    }
    this.#badges.replaceChildren(
      createElement("span", `holdem-hand ${toolbarBadge}`, `${labels.hand} #${view.handNumber}`),
      termButton(
        "table:blinds",
        `holdem-blinds ${toolbarBadge} ${termStyle}`,
        `${labels.blinds} ${config.smallBlind}/${config.bigBlind}`,
      ),
    );

    const viewerSeat = view.viewerSeatId
      ? view.seats.find(({ id }) => id === view.viewerSeatId)
      : undefined;
    const hint = analyzeHandHint(viewerSeat?.holeCards ?? null, view.communityCards, {
      hasFolded: viewerSeat?.hasFolded,
    });
    this.#lastHint = hint;
    this.#renderTracker(hint);
    const showHint = result === null && this.#hintEnabled && hint !== null;
    const hintedCards = showHint ? new Set(hint.highlightCards.map(formatCardCode)) : emptySet;
    const handBadge = showHint ? formatHandSummary(hint, labels) : null;
    const handTermKey: HoldemTermKey | null = !showHint
      ? null
      : hint.street === "preflop" && hint.preflopShape !== null
        ? `shape:${hint.preflopShape}`
        : hint.currentCategory !== null
          ? `category:${hint.currentCategory}`
          : null;
    const winningCards = new Set(
      result?.showdowns
        .filter(({ seatId }) => result.winners.includes(seatId))
        .flatMap(({ hand }) => hand.bestCards.map(formatCardCode)),
    );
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

    this.#renderStreets(
      view.street,
      !suppressTransition && previous !== null && previous.street !== view.street,
    );
    this.#pot.textContent = `${labels.pot} ${result?.potAwarded ?? view.pot}`;
    animate(this.#table, "holdem-table--allin", transition.latestAction?.action.type === "all-in");
    animate(this.#pot, "holdem-pot--pulse", transition.potChanged);
    const breakdown = result?.potBreakdown ?? view.sidePots;
    this.#pots.replaceChildren();
    if (breakdown.length > 1) {
      for (const [index, { amount }] of breakdown.entries()) {
        const name = index === 0 ? labels.mainPot : `${labels.sidePot} ${index}`;
        this.#pots.append(
          termButton(
            index === 0 ? "table:main-pot" : "table:side-pot",
            `holdem-pot-share ${termStyle} rounded-pill shrink-0 bg-elevated px-2.5 py-0.5 text-xs/[1.4] whitespace-nowrap text-ink-muted`,
            `${name} ${amount}`,
          ),
        );
      }
    }

    this.#board.replaceChildren();
    for (let index = 0; index < 5; index++) {
      const card = view.communityCards[index];
      if (!card) {
        this.#board.append(
          createElement(
            "span",
            "holdem-empty-card flex aspect-5/7 w-full rounded-sm border border-dashed border-line-strong bg-canvas/40",
          ),
        );
        continue;
      }

      const delayMs = dealtByIndex.get(index);
      const code = formatCardCode(card);
      const isWinner = winningCards.has(code);
      const face = createCardElement(card, {
        isWinner,
        isHinted: !isWinner && hintedCards.has(code),
        isDealt: delayMs !== undefined,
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
      options.statusMessage === undefined &&
      view.viewerSeatId !== null &&
      view.viewerSeatId === view.actingSeatId;

    this.#status.textContent = options.statusMessage ?? tableStatus(view, labels);
    this.#status.classList.toggle("holdem-status--settled", result !== null);
    this.#status.classList.toggle("holdem-status--your-turn", isViewerTurn);
    // Winner styles also start animations when the restored seats and cards enter the DOM.
    this.#status.style.animationName = suppressTransition ? "none" : "";
    if (suppressTransition && result !== null) {
      for (const node of this.#root.querySelectorAll<HTMLElement>(
        ".holdem-seat--winner, .holdem-card--winner, .holdem-winnings",
      )) {
        node.style.animationName = "none";
      }
    }
    if (transition.settlementDelayMs > 0) {
      this.#status.style.setProperty("--settle-delay", `${transition.settlementDelayMs}ms`);
    } else {
      this.#status.style.removeProperty("--settle-delay");
    }

    this.#renderHistory(view.log, transition.latestAction);
    // Preserve the selected bet and its live controls during a hint refresh.
    const canPreserveControls =
      suppressTransition &&
      lastRender?.view === view &&
      lastRender.legalActions === legalActions &&
      lastRender.options.canAdvanceHand === options.canAdvanceHand &&
      lastRender.options.canRematch === options.canRematch &&
      lastRender.options.canReturnToLobby === options.canReturnToLobby &&
      lastRender.options.waitingMessage === options.waitingMessage &&
      lastRender.options.showSoloControls === options.showSoloControls &&
      lastRender.options.canStartNewMatch === options.canStartNewMatch;
    if (!canPreserveControls) {
      this.#renderControls(view, viewerSeat, legalActions, options);
    }
    this.#termTooltip.sync();

    if (previous !== null && suppressTransition === false) {
      this.#trySound(() => playTransition(this.#sound, transition, profile.cardStaggerMs));
    }
  }

  /** Removes the table and permanently stops rendering and input. */
  dispose(): void {
    if (this.#lifetime.signal.aborted) {
      return;
    }
    this.#turn.abort();
    this.#turnShortcuts.clear();
    this.#lifetime.abort();
    this.#termTooltip.dispose();
    this.#dialogAbort?.abort();
    this.#dialog.replaceChildren();
    this.#root.remove();
    this.#lastRender = null;
    this.#lastHint = null;
    if (this.#ownsSound) {
      this.#trySound(() => this.#sound.dispose());
    }
  }

  /** Resolves only known terms on the visible table, with examples for ranked hands. */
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
    if (key.startsWith("category:")) {
      const category = key.slice("category:".length);
      if (hasOwnKey(HOLDEM_HAND_EXAMPLE_BY_CATEGORY, category)) {
        const { cards, coreCount } = HOLDEM_HAND_EXAMPLE_BY_CATEGORY[category];
        return { ...entry, example: { cards, coreCount } };
      }
    }
    return entry;
  }

  /** Keeps focus and pinned definitions on the same street across turns. */
  #renderStreets(street: Street, hasChanged: boolean) {
    const activeIndex = STREET_ORDER.indexOf(street);
    for (const [index, step] of this.#streetSteps.entries()) {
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

  /** Retires the previous turn's controls and shortcuts together. */
  #renderControls(
    view: SeatTableView,
    viewerSeat: PublicSeatView | undefined,
    legalActions: LegalActions,
    options: HoldemTableRenderOptions,
  ) {
    this.#turn.abort();
    this.#turnShortcuts.clear();
    this.#turn = new AbortController();
    this.#controls.replaceChildren();
    if (view.viewerSeatId === null) {
      return;
    }

    const { result, matchWinnerId, seats, actingSeatId } = view;
    if (result) {
      const dock =
        matchWinnerId === null
          ? this.#settledDock(seats, result, viewerSeat, options)
          : this.#matchOverDock(view, matchWinnerId, options);
      this.#controls.append(dock);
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
      this.#controls.append(element);
      for (const [key, control] of Object.entries(shortcuts)) {
        this.#turnShortcuts.set(key, control);
      }
      return;
    }

    const { showSoloControls = true, canStartNewMatch = true, waitingMessage } = options;
    const actor = seats.find(({ id }) => id === actingSeatId);
    const status = createElement(
      "div",
      `${dockStatus} flex flex-wrap items-center justify-center gap-2`,
      "",
      "dock-status",
    );
    if (viewerSeat?.stack === 0 && viewerSeat.isSittingOut) {
      status.textContent = `${labels.eliminatedNotice} (${labels.spectating}${actor ? ` - ${actor.name}` : ""})`;
      if (showSoloControls && canStartNewMatch) {
        status.append(this.#rematchButton(labels.playAgain, holdemButtons.secondary));
      }
    } else if (viewerSeat?.hasFolded) {
      status.textContent = `${labels.foldedSpectating}${actor ? ` (${labels.waitingForActor}: ${actor.name})` : ""}`;
    } else {
      status.textContent = actor
        ? `${labels.waitingForActor}: ${actor.name}`
        : (waitingMessage ?? "");
    }
    this.#controls.append(status);
  }

  /** Shows match results with the replay and lobby actions available to this viewer. */
  #matchOverDock(view: SeatTableView, matchWinnerId: string, options: HoldemTableRenderOptions) {
    const { seats } = view;
    const {
      showSoloControls = true,
      canRematch = options.canStartNewMatch ?? true,
      canReturnToLobby = false,
      waitingMessage,
    } = options;
    const labels = this.#labels;
    const { signal } = this.#turn;
    const dock = createElement("div", "holdem-match-over grid grid-cols-1 gap-2");
    const won = matchWinnerId === view.viewerSeatId;
    const winnerName = seats.find(({ id }) => id === matchWinnerId)?.name ?? matchWinnerId;
    const title = won ? labels.matchVictory : `${winnerName}${labels.wonMatchSuffix}`;
    const summary = createElement(
      "p",
      `holdem-match-summary text-center text-sm leading-snug font-semibold ${won ? "text-positive" : "text-ink"}`,
      `${title} (${view.handNumber}${labels.handsPlayedSuffix})`,
      "match-summary",
    );
    const row = createElement("div", "flex flex-wrap items-center justify-center gap-2");
    if (canRematch) {
      const rematch = this.#rematchButton(
        showSoloControls ? labels.playAgain : labels.rematch,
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
    dock.append(summary, row);
    return dock;
  }

  /** Keeps next-hand shortcuts available even when solo elimination offers an immediate replay. */
  #settledDock(
    seats: readonly PublicSeatView[],
    result: HandResult,
    viewerSeat: PublicSeatView | undefined,
    options: HoldemTableRenderOptions,
  ) {
    const {
      showSoloControls = true,
      canAdvanceHand = true,
      canStartNewMatch = true,
      waitingMessage,
    } = options;
    const labels = this.#labels;
    const { signal } = this.#turn;
    const dock = createElement("div", "holdem-settled-dock grid grid-cols-1 gap-2");
    const winners = describeWinners(seats, result, labels);
    const summary =
      result.reason === "fold"
        ? `${winners.map(({ description }) => description).join(", ")} - ${labels.wonByFold} (+${result.potAwarded})`
        : winners.map(({ description, payout }) => `${description} +${payout}`).join(", ");
    const eliminated = showSoloControls && viewerSeat?.stack === 0;
    const message = eliminated ? `${labels.eliminatedNotice} ${summary}` : summary;
    const handSummary = createElement(
      "p",
      "holdem-hand-summary truncate text-center text-xs/[1.4] text-ink-muted",
      message,
      "hand-summary",
    );
    handSummary.title = message;
    dock.append(handSummary);
    if (!canAdvanceHand) {
      dock.append(
        createElement(
          "p",
          dockStatus,
          waitingMessage ?? labels.p2p.waitingForNextHand,
          "dock-status",
        ),
      );
      return dock;
    }

    const canReplay = eliminated && canStartNewMatch;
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
    if (canReplay) {
      const row = createElement("div", "flex flex-wrap items-center gap-2");
      row.append(
        this.#rematchButton(labels.playAgain, `${holdemButtons.primary} flex-1`),
        nextHand,
      );
      dock.append(row);
    } else {
      dock.append(nextHand);
    }
    this.#bindNextShortcuts(nextHand);
    return dock;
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

  /** Advances to the next hand until the match ends, then offers a replay. */
  #bindNextShortcuts(control: HTMLButtonElement) {
    this.#turnShortcuts.set("n", control);
    this.#turnShortcuts.set("enter", control);
  }

  /** Keeps optional playback failures from interrupting input or session updates. */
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

  /** Keeps guide interactions independent of turn changes and lobby updates. */
  #toggleRulesGuide(open = this.#dialog.childElementCount === 0) {
    if (!open) {
      this.#closeRulesGuide();
      return;
    }

    this.#termTooltip.hide();
    this.#dialogAbort = new AbortController();
    const guide = renderRulesGuide(
      this.#labels,
      () => this.#closeRulesGuide(),
      this.#dialogAbort.signal,
    );
    this.#dialog.replaceChildren(guide);
    this.#rulesToggle.setAttribute("aria-expanded", "true");
    guide.querySelector("button")?.focus();
  }

  #closeRulesGuide() {
    this.#dialogAbort?.abort();
    this.#dialogAbort = undefined;
    this.#dialog.replaceChildren();
    this.#rulesToggle.setAttribute("aria-expanded", "false");
    this.#rulesToggle.focus();
  }

  /** Keeps Tab and Shift+Tab inside the guide while the table is covered. */
  #wrapGuideFocus(event: KeyboardEvent) {
    const first = this.#dialog.querySelector("button");
    const last = this.#dialog.querySelector<HTMLElement>('[role="tabpanel"]');
    if (document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  /** Gives the rules guide priority over lobby and table shortcuts. */
  #handleShortcut(event: KeyboardEvent) {
    if (
      event.defaultPrevented ||
      event.repeat ||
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

    if (
      this.#overlay.childElementCount > 0 ||
      ownsKeyboard(event.target) ||
      ownsKeyboard(document.activeElement)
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

  #renderTracker(hint: HandHint | null) {
    if (this.#trackerVisible) {
      this.#trackerSlot.replaceChildren(renderDeckTracker(hint, this.#labels));
    } else {
      this.#trackerSlot.replaceChildren();
    }
    this.#termTooltip.sync();
  }

  /** Lists the twelve most recent decisions with their street and chip amount. */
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
