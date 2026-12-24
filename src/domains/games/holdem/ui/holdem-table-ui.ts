// cspell:words allin prefs
import { HoldemSoundEngine, type HoldemSoundPlayer } from "../audio/holdem-sound-engine.ts";
import {
  DEFAULT_HOLDEM_SPEED,
  HOLDEM_PACING_PROFILES,
  HOLDEM_SPEEDS,
  type HoldemSpeed,
} from "../constants/pacing.ts";
import type { ActionLogEntry, LegalActions, PlayerAction, SeatTableView } from "../types/game.ts";
import { createCardElement } from "./create-card-element.ts";
import { createElement } from "./create-element.ts";
import { describeTableTransition, type TableTransition } from "./describe-table-transition.ts";
import { formatCardCode } from "./format-card-code.ts";
import { formatDecisionText } from "./format-decision-text.ts";
import { getHoldemLabels, type HoldemLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";
import { renderActions, type RenderedActions } from "./render-actions.ts";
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
  /** Requests a new solo match with the selected number of seats. */
  readonly onSeatCountChange?: (seatCount: 2 | 4 | 6) => void;
  /** Reports a speed selected on the toolbar. */
  readonly onSpeedChange?: (speed: HoldemSpeed) => void;
  /** Reports a mute change made by button or shortcut. */
  readonly onMuteChange?: (muted: boolean) => void;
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

const compactRow = "flex flex-wrap items-center gap-2 [@media(max-width:640px)]:gap-1.5";
const toolbarBadge = "rounded-pill bg-panel px-3 py-[0.35rem] [@media(max-width:640px)]:px-2";
const panelFrame = "rounded-lg border border-line-strong";
const hideInLobby = "group-has-[.holdem-overlay:not(:empty)]/app:hidden";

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

/** Distinguishes tied pots from separate wins in a multi-pot showdown. */
function tableStatus(view: SeatTableView, labels: HoldemLabels) {
  const { result, matchWinnerId, actingSeatId, seats } = view;
  if (result) {
    const split = result.potBreakdown.some(({ winners }) => winners.length > 1);
    const summaries = seats
      .filter(({ id }) => result.winners.includes(id))
      .map(({ id, name }) => {
        const hand = result.showdowns.find(({ seatId }) => seatId === id)?.hand;
        return hand ? `${name} (${labels.categories[hand.category]})` : name;
      });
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

/** Leaves keyboard input to the focused control or toolbar extension. */
function ownsKeyboard(target: EventTarget | null) {
  return (
    (target instanceof HTMLElement && target.isContentEditable) ||
    (target instanceof Element &&
      Boolean(target.closest("input, textarea, select, button, a, .holdem-toolbar-extra")))
  );
}

/** Displays a projected table and keeps controller slots mounted between turns. */
export class HoldemTableUi {
  readonly #lifetime = new AbortController();
  #turn = new AbortController();
  readonly #turnShortcuts = new Map<string, HTMLButtonElement>();
  readonly #labels: HoldemLabels;
  readonly #callbacks: HoldemTableUiCallbacks;
  readonly #sound: HoldemSoundPlayer;
  readonly #ownsSound: boolean;
  #speed: HoldemSpeed;
  #previousView: SeatTableView | null = null;
  readonly #root = createElement(
    "div",
    [
      "holdem-app group/app mx-auto flex min-h-[calc(100dvh-var(--nav-height))] w-full max-w-app min-w-0 flex-col gap-3",
      "bg-canvas px-[clamp(0.75rem,2vw,1.25rem)] py-[clamp(0.625rem,1.5vw,1rem)]",
      "text-sm/[1.4] wrap-anywhere text-ink tabular-nums [&_*:not(button)]:min-w-0",
      "[@media(max-width:640px)]:gap-2.5 [@media(max-width:640px)]:p-2.5",
    ].join(" "),
    "",
    "app",
  );
  readonly #picker = createElement(
    "div",
    `holdem-seat-count ${holdemButtons.track} [@media(max-width:640px)]:flex-auto`,
  );
  readonly #choices;
  readonly #restart: HTMLButtonElement;
  readonly #prefs = createElement(
    "div",
    "holdem-prefs flex flex-wrap items-center gap-2 [@media(max-width:640px)]:w-full",
  );
  readonly #speedPicker = createElement(
    "div",
    `holdem-speed ${holdemButtons.track} [@media(max-width:640px)]:flex-auto`,
    "",
    "speed",
  );
  readonly #speedChoices;
  readonly #soundToggle: HTMLButtonElement;
  readonly #badges = createElement(
    "div",
    `holdem-badges ${hideInLobby} ms-auto flex flex-wrap items-center gap-2 font-semibold text-ink-muted [@media(max-width:640px)]:mx-auto [@media(max-width:640px)]:text-xs/[1.4]`,
  );
  readonly #extra = createElement(
    "div",
    `holdem-toolbar-extra ${compactRow} max-w-full justify-between empty:hidden has-[>:nth-child(2)]:flex-auto [@media(max-width:640px)]:flex-auto`,
    "",
    "toolbar-extra",
  );
  readonly #table = createElement(
    "div",
    [
      `holdem-table ${panelFrame} grid flex-1 grid-rows-[auto_1fr] items-start gap-3 bg-panel`,
      "px-[clamp(0.875rem,2vw,1.5rem)] py-[clamp(0.75rem,1.5vw,1.125rem)] text-center",
      "[@media(max-width:640px)]:gap-3.5 [@media(max-width:640px)]:px-2 [@media(max-width:640px)]:py-3.5",
      "motion-safe:[&.holdem-table--allin]:animate-[holdem-table-impact_var(--duration-slow)_var(--ease-out)]",
    ].join(" "),
  );
  readonly #opponents = createElement(
    "div",
    "holdem-opponents flex flex-wrap justify-center gap-3 [@media(max-width:640px)]:gap-1.5",
  );
  readonly #street = createElement(
    "strong",
    "holdem-street text-xs/[1.4] tracking-[0.1em] text-ink-muted uppercase motion-safe:[&.holdem-street--changed]:animate-[holdem-value-pulse_var(--duration-slow)_var(--ease-out)]",
    "",
    "street",
  );
  readonly #pot = createElement(
    "strong",
    `holdem-pot ${holdemButtons.chipAmount} text-[clamp(1.5rem,3vw,2rem)] leading-[1.2] tabular-nums motion-safe:[&.holdem-pot--pulse]:animate-[holdem-value-pulse_var(--duration-slow)_var(--ease-out)]`,
    "",
    "pot",
  );
  readonly #pots = createElement(
    "div",
    "holdem-pots flex h-6 w-full flex-nowrap items-center justify-center gap-1.5 overflow-x-auto",
  );
  readonly #board = createElement(
    "div",
    "holdem-board my-1 grid w-full max-w-100 grid-cols-5 gap-[clamp(0.375rem,1vw,0.75rem)]",
  );
  readonly #status = createElement(
    "div",
    "holdem-status min-h-[2.375rem] w-full max-w-100 rounded-lg border border-line bg-elevated px-4 py-2 text-[0.9375rem] font-semibold text-balance [&.holdem-status--settled]:bg-ink [&.holdem-status--settled]:text-canvas motion-safe:[&.holdem-status--settled]:animate-[holdem-status-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
  );
  readonly #player = createElement("div", "holdem-player empty:hidden");
  readonly #controls = createElement(
    "div",
    "holdem-controls grid min-h-[104px] grid-cols-1 content-center [@media(max-width:640px)]:min-h-[98px] [.holdem-player:empty+&]:empty:hidden",
  );
  readonly #history = createElement(
    "ol",
    "holdem-history mt-1.5 grid h-[6.25rem] content-start gap-0.5 overflow-hidden text-[0.8125rem]/[1.4]",
  );
  readonly #overlay = createElement(
    "div",
    "holdem-overlay absolute inset-0 z-1 grid grid-cols-1 place-items-center overflow-auto rounded-lg bg-ink/35 p-3 backdrop-blur-[4px] empty:hidden *:max-w-full motion-safe:animate-[holdem-overlay-in_var(--duration-slow)_var(--ease-out)]",
    "",
    "overlay",
  );

  /** Mounts the table and registers shortcuts until disposal. */
  constructor(container: HTMLElement, options: HoldemTableUiOptions) {
    const { callbacks, initialMuted = false } = options;
    this.#callbacks = callbacks;
    this.#ownsSound = options.sound === undefined;
    this.#sound = options.sound ?? new HoldemSoundEngine({ initialMuted });
    this.#speed = options.initialSpeed ?? DEFAULT_HOLDEM_SPEED;
    this.#labels = getHoldemLabels(options.locale);
    const labels = this.#labels;
    const { signal } = this.#lifetime;

    this.#root.lang = labels.locale;
    const unlock = () => this.#trySound(() => this.#sound.unlock());
    this.#root.addEventListener("pointerdown", unlock, { signal, passive: true });
    this.#root.addEventListener("keydown", unlock, { signal, passive: true });
    const toolbar = createElement(
      "div",
      `holdem-toolbar ${compactRow} border-b border-line pb-3.5 [@media(max-width:640px)]:justify-between [@media(max-width:640px)]:pb-2.5`,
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
      `${holdemButtons.base} inline-flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-md border border-control bg-elevated px-2.5 font-semibold text-ink-muted aria-pressed:text-ink`,
    );
    this.setMuted(initialMuted);
    this.#prefs.append(this.#speedPicker, this.#soundToggle);
    toolbar.append(this.#picker, this.#restart, this.#prefs, this.#badges, this.#extra);

    // The overlay content sets the stage height while the table stays behind it.
    const stage = createElement(
      "div",
      [
        "holdem-stage relative flex flex-1 flex-col gap-4 [@media(max-width:640px)]:gap-2.5",
        "has-[.holdem-overlay:not(:empty)]:grid has-[.holdem-overlay:not(:empty)]:grid-cols-1",
        "has-[.holdem-overlay:not(:empty)]:*:relative has-[.holdem-overlay:not(:empty)]:*:[grid-area:1/1]",
      ].join(" "),
    );
    const center = createElement(
      "div",
      "holdem-center grid w-full grid-cols-1 justify-items-center gap-1.5 self-center",
    );
    this.#status.setAttribute("role", "status");
    center.append(this.#street, this.#pot, this.#pots, this.#board, this.#status);
    this.#table.append(this.#opponents, center);

    // Tailwind max-* excludes the breakpoint itself. Keep the original inclusive grid changes.
    const panel = createElement(
      "div",
      [
        `holdem-player-panel ${panelFrame} ${hideInLobby} grid items-center gap-4 bg-elevated p-4`,
        "grid-cols-[minmax(13rem,1fr)_minmax(20rem,1.7fr)_minmax(14rem,1fr)] has-[.holdem-player:empty]:grid-cols-1",
        "max-[960px]:grid-cols-[13rem_minmax(0,1fr)] [@media(width:960px)]:grid-cols-[13rem_minmax(0,1fr)]",
        "max-[640px]:grid-cols-1 [@media(width:640px)]:grid-cols-1",
        "[@media(max-width:640px)]:gap-2.5 [@media(max-width:640px)]:p-2.5",
      ].join(" "),
    );
    const log = createElement(
      "div",
      [
        "holdem-log self-stretch border-s border-line ps-4",
        "[@media(max-width:960px)]:col-span-full [@media(max-width:960px)]:border-s-0 [@media(max-width:960px)]:border-t",
        "[@media(max-width:960px)]:ps-0 [@media(max-width:960px)]:pt-2.5",
      ].join(" "),
    );
    log.append(
      createElement("strong", "holdem-log-title block text-[0.8125rem]/[1.4]", labels.log),
      this.#history,
    );
    panel.append(this.#player, this.#controls, log);
    stage.append(this.#table, panel, this.#overlay);
    this.#root.append(
      toolbar,
      stage,
      createElement(
        "p",
        `holdem-shortcuts ${hideInLobby} text-center text-xs/[1.4] text-ink-muted`,
        labels.shortcuts,
      ),
    );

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

    this.#turn.abort();
    this.#turnShortcuts.clear();
    this.#turn = new AbortController();
    const { showSoloControls = true, canStartNewMatch = true, canAdvanceHand = true } = options;
    const { config, result } = view;
    const labels = this.#labels;
    const previous = this.#previousView;
    const profile = HOLDEM_PACING_PROFILES[this.#speed];
    const suppressTransition = options.suppressTransition === true;
    const transition = suppressTransition
      ? neutralTransition
      : describeTableTransition(previous, view, profile, { forceNewHand: options.forceNewHand });
    if (suppressTransition || transition.isNewHand) {
      this.cancelPendingAudio();
    }
    this.#previousView = view;
    const dealtByIndex = new Map(
      transition.dealtBoardCards.map(({ index, delayMs }) => [index, delayMs]),
    );

    this.#picker.hidden = showSoloControls === false;
    this.#restart.hidden = showSoloControls === false;
    this.#restart.disabled = this.#restart.hidden || canStartNewMatch === false;
    for (const { count, choice } of this.#choices) {
      choice.setAttribute("aria-pressed", String(count === view.seats.length));
      choice.disabled = this.#callbacks.onSeatCountChange === undefined || this.#restart.disabled;
    }
    this.#badges.replaceChildren(
      createElement("span", `holdem-hand ${toolbarBadge}`, `${labels.hand} #${view.handNumber}`),
      createElement(
        "span",
        `holdem-blinds ${toolbarBadge}`,
        `${labels.blinds} ${config.smallBlind}/${config.bigBlind}`,
      ),
    );

    const winningCards = new Set(
      result?.showdowns
        .filter(({ seatId }) => result.winners.includes(seatId))
        .flatMap(({ hand }) => hand.bestCards.map(formatCardCode)),
    );
    this.#opponents.replaceChildren();
    this.#player.replaceChildren();
    for (const seat of view.seats) {
      const area = seat.id === view.viewerSeatId ? this.#player : this.#opponents;
      area.append(renderSeat(seat, view, labels, winningCards, transition));
    }

    this.#street.textContent = labels.streets[view.street];
    this.#pot.textContent = `${labels.pot} ${result?.potAwarded ?? view.pot}`;
    animate(this.#table, "holdem-table--allin", transition.latestAction?.action.type === "all-in");
    animate(this.#pot, "holdem-pot--pulse", transition.potChanged);
    animate(
      this.#street,
      "holdem-street--changed",
      suppressTransition === false && previous !== null && previous.street !== view.street,
    );
    const breakdown = result?.potBreakdown ?? view.sidePots;
    this.#pots.replaceChildren();
    if (breakdown.length > 1) {
      for (const [index, { amount }] of breakdown.entries()) {
        const name = index === 0 ? labels.mainPot : `${labels.sidePot} ${index}`;
        this.#pots.append(
          createElement(
            "span",
            "holdem-pot-share rounded-pill shrink-0 bg-elevated px-2.5 py-0.5 text-xs/[1.4] whitespace-nowrap text-ink-muted",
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
      const isWinner = winningCards.has(formatCardCode(card));
      const face = createCardElement(card, { isWinner, isDealt: delayMs !== undefined });
      if (delayMs !== undefined) {
        face.style.setProperty("--deal-delay", `${delayMs}ms`);
      }
      if (isWinner && transition.settlementDelayMs > 0) {
        face.style.setProperty("--settle-delay", `${transition.settlementDelayMs}ms`);
      }
      this.#board.append(face);
    }

    this.#status.textContent = options.statusMessage ?? tableStatus(view, labels);
    this.#status.classList.toggle("holdem-status--settled", result !== null);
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

    this.#controls.replaceChildren();
    const { signal } = this.#turn;
    if (result && view.matchWinnerId === null && canAdvanceHand) {
      const nextHand = button(
        "next-hand",
        labels.nextHand,
        () => {
          this.#playClick();
          this.#callbacks.onNextHand();
        },
        signal,
        `${holdemButtons.primary} w-full`,
      );
      this.#controls.append(nextHand);
      this.#turnShortcuts.set("n", nextHand);
      this.#turnShortcuts.set("enter", nextHand);
    } else if (result === null && view.viewerSeatId && view.viewerSeatId === view.actingSeatId) {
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
    }

    this.#renderHistory(view.log, transition.latestAction);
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
    this.#root.remove();
    this.#previousView = null;
    if (this.#ownsSound) {
      this.#trySound(() => this.#sound.dispose());
    }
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

  /** Dispatches a shortcut only when the current turn offers its action. */
  #handleShortcut(event: KeyboardEvent) {
    if (
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      this.#overlay.childElementCount > 0 ||
      ownsKeyboard(event.target) ||
      ownsKeyboard(document.activeElement)
    ) {
      return;
    }

    const key = event.key.toLowerCase();
    const action = key === "m" ? this.#soundToggle : this.#turnShortcuts.get(key);
    if (action && action.disabled === false) {
      event.preventDefault();
      action.click();
    }
  }

  /** Lists the five most recent decisions with their street and chip amount. */
  #renderHistory(log: SeatTableView["log"], latestAction: ActionLogEntry | null) {
    const labels = this.#labels;
    this.#history.replaceChildren();
    if (log.length === 0) {
      this.#history.append(
        createElement("li", "holdem-empty-log truncate text-ink-muted", labels.emptyLog),
      );
    }

    for (const [index, entry] of log.slice(-5).reverse().entries()) {
      const entryStyle =
        index === 0 && latestAction !== null
          ? "holdem-entry--latest font-semibold text-ink motion-safe:animate-[holdem-entry-in_var(--duration-normal)_var(--ease-out)]"
          : "text-ink-muted";
      const line = createElement(
        "li",
        `holdem-entry grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-baseline gap-1 whitespace-nowrap ${entryStyle}`,
      );
      line.append(
        createElement("span", "holdem-log-street truncate", labels.streets[entry.street]),
        createElement("span", "holdem-name truncate", entry.actorName),
        createElement("span", "holdem-decision shrink-0", formatDecisionText(entry, labels)),
      );
      this.#history.append(line);
    }
  }
}
