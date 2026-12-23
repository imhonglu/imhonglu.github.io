// cspell:words allin prefs
import { HoldemSoundEngine, type HoldemSoundPlayer } from "../audio/holdem-sound-engine.ts";
import {
  DEFAULT_HOLDEM_SPEED,
  HOLDEM_PACING_PROFILES,
  HOLDEM_SPEEDS,
  type HoldemSpeed,
} from "../constants/pacing.ts";
import type { Card } from "../types/card.ts";
import type {
  ActionLogEntry,
  LegalActions,
  PlayerAction,
  PublicSeatView,
  SeatTableView,
} from "../types/game.ts";
import { createCardElement } from "./create-card-element.ts";
import { describeTableTransition, type TableTransition } from "./describe-table-transition.ts";
import { formatCardCode } from "./format-card-code.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";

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

function element<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text = "") {
  const node = document.createElement(tag);
  node.className = `holdem-${name}`;
  node.textContent = text;
  return node;
}

function button(name: string, label: string, onClick: () => void, signal: AbortSignal) {
  const control = element("button", name, label);
  control.type = "button";
  control.dataset.testid = control.className;
  control.addEventListener("click", onClick, { signal });
  return control;
}

function soundIcon(muted: boolean) {
  const icon = element("span", "sound-icon");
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

/** Aligns hole and board card reveals with the winner highlights. */
function renderCard(
  card: Card | null,
  winningCards: ReadonlySet<string>,
  delayMs: number | undefined,
  settlementDelayMs: number,
  isCompact = false,
) {
  const isWinner = card !== null && winningCards.has(formatCardCode(card));
  const face = createCardElement(card, { isCompact, isWinner });
  if (delayMs !== undefined) {
    face.classList.add("holdem-card--dealt");
    face.style.setProperty("--deal-delay", `${delayMs}ms`);
  }
  if (isWinner && settlementDelayMs > 0) {
    face.style.setProperty("--settle-delay", `${settlementDelayMs}ms`);
  }
  return face;
}

/** Uses street totals for sized bets and the actual contribution for other decisions. */
function decisionText({ action, chipsDelta }: ActionLogEntry, labels: HoldemLabels) {
  const amount = "amount" in action ? action.amount : chipsDelta;
  return `${labels.actions[action.type]}${amount > 0 ? ` ${amount}` : ""}`;
}

/** Renders one seat without inferring cards that the projection withheld. */
function renderSeat(
  seat: PublicSeatView,
  view: SeatTableView,
  labels: HoldemLabels,
  winningCards: ReadonlySet<string>,
  transition: TableTransition,
) {
  const isOpponent = seat.id !== view.viewerSeatId;
  const isWinner = view.result?.winners.includes(seat.id) ?? false;
  const root = element("div", "seat");
  root.classList.toggle("holdem-seat--active", seat.id === view.actingSeatId);
  root.classList.toggle("holdem-seat--folded", seat.hasFolded);
  root.classList.toggle("holdem-seat--winner", isWinner);
  if (isWinner && transition.settlementDelayMs > 0) {
    root.style.setProperty("--settle-delay", `${transition.settlementDelayMs}ms`);
  }

  const heading = element("div", "seat-heading");
  heading.append(element("strong", "name", seat.name));
  if (view.seats[view.buttonIndex]?.id === seat.id) {
    heading.append(element("span", "dealer", labels.dealer));
  }
  if (seat.id === view.smallBlindSeatId) {
    heading.append(element("span", "blind", labels.smallBlind));
  }
  if (seat.id === view.bigBlindSeatId) {
    heading.append(element("span", "blind", labels.bigBlind));
  }

  const cards = element("div", "hole");
  for (let index = 0; index < seat.holeCardCount; index++) {
    const card = seat.holeCards?.[index] ?? null;
    const delayMs = transition.isNewHand ? index * 80 : undefined;
    cards.append(renderCard(card, winningCards, delayMs, transition.settlementDelayMs, isOpponent));
  }

  const stack = element("strong", "stack", String(seat.stack));
  stack.classList.toggle("holdem-stack--changed", transition.changedStackSeatIds.includes(seat.id));
  stack.setAttribute("aria-label", `${labels.stack} ${seat.stack}`);
  const info = element("div", "seat-info");
  info.append(heading, stack);
  if (seat.id === view.actingSeatId && isOpponent && view.result === null) {
    root.classList.add("holdem-seat--thinking");
    const thinking = element("span", "thinking");
    for (let index = 0; index < 3; index++) {
      const dot = document.createElement("span");
      dot.setAttribute("aria-hidden", "true");
      thinking.append(dot);
    }
    thinking.append(element("span", "sr-only", labels.thinking));
    info.append(thinking);
  }
  const { latestAction } = transition;
  if (latestAction?.actorId === seat.id) {
    root.classList.add("holdem-seat--acted");
    const callout = element("span", "callout", decisionText(latestAction, labels));
    callout.dataset.testid = "holdem-action-callout";
    callout.classList.toggle("holdem-callout--allin", latestAction.action.type === "all-in");
    info.append(callout);
  }
  if (seat.streetBet > 0 && view.result === null) {
    info.append(element("span", "commitment", `${labels.actions.bet} ${seat.streetBet}`));
  }
  if (isWinner) {
    info.append(
      element("strong", "winnings", `${labels.winner} +${view.result?.payouts[seat.id]}`),
    );
  } else if (seat.isSittingOut || seat.hasFolded || seat.isAllIn) {
    const state = seat.isSittingOut
      ? labels.sittingOut
      : seat.hasFolded
        ? labels.folded
        : labels.actions["all-in"];
    info.append(element("span", "seat-state", state));
  }

  root.append(info, cards);
  return root;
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

/** Offers only legal decisions, sizing raises to street totals after the call. */
function renderActions(
  view: SeatTableView,
  legal: LegalActions,
  labels: HoldemLabels,
  onAction: HoldemTableUiCallbacks["onAction"],
  onPreset: () => void,
  signal: AbortSignal,
) {
  const actions = element("div", "actions");
  const row = element("div", "buttons");
  const { canFold, canCheck, callAmount, canBet, canRaise, minBetTo, maxBetTo, canAllIn } = legal;
  if (canFold) {
    row.append(
      button("action-fold", labels.actions.fold, () => onAction({ type: "fold" }), signal),
    );
  }
  if (canCheck) {
    row.append(
      button("action-check", labels.actions.check, () => onAction({ type: "check" }), signal),
    );
  } else if (callAmount > 0) {
    row.append(
      button(
        "action-call",
        `${labels.actions.call} ${callAmount}`,
        () => onAction({ type: "call" }),
        signal,
      ),
    );
  }

  if (canBet || canRaise) {
    const type = canBet ? "bet" : "raise";
    const title = canBet ? labels.actions.bet : labels.raiseTo;
    const slider = element("input", "slider");
    slider.type = "range";
    slider.min = String(minBetTo);
    slider.max = String(maxBetTo);
    slider.value = slider.min;
    slider.setAttribute("aria-label", title);
    const submit = button(
      "action-bet",
      "",
      () => onAction({ type, amount: slider.valueAsNumber }),
      signal,
    );
    const update = () => {
      submit.textContent = `${title} ${slider.value}`;
    };
    slider.addEventListener("input", update, { signal });
    update();

    const sizing = element("div", "sizing");
    sizing.append(slider);
    const potAfterCall = view.pot + callAmount;
    const presets: readonly [string, string, number][] = [
      ["half", labels.halfPot, view.currentBet + Math.round(potAfterCall / 2)],
      ["pot", labels.pot, view.currentBet + potAfterCall],
      ["max", labels.max, maxBetTo],
    ];
    for (const [key, label, amount] of presets) {
      sizing.append(
        button(
          `quick-${key}`,
          label,
          () => {
            onPreset();
            slider.value = String(Math.min(maxBetTo, Math.max(minBetTo, amount)));
            update();
          },
          signal,
        ),
      );
    }
    actions.append(sizing);
    row.append(submit);
  }

  if (canAllIn) {
    row.append(
      button("action-allin", labels.actions["all-in"], () => onAction({ type: "all-in" }), signal),
    );
  }
  actions.append(row);
  return actions;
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

const shortcuts = new Map([
  ["f", ".holdem-action-fold"],
  ["c", ".holdem-action-check, .holdem-action-call"],
  ["r", ".holdem-action-bet"],
  ["n", ".holdem-next-hand"],
  ["enter", ".holdem-next-hand"],
]);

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
  readonly #labels: HoldemLabels;
  readonly #callbacks: HoldemTableUiCallbacks;
  readonly #sound: HoldemSoundPlayer;
  readonly #ownsSound: boolean;
  #speed: HoldemSpeed;
  #previousView: SeatTableView | null = null;
  readonly #root = element("div", "app");
  readonly #picker = element("div", "seat-count");
  readonly #choices;
  readonly #restart: HTMLButtonElement;
  readonly #prefs = element("div", "prefs");
  readonly #speedPicker = element("div", "speed");
  readonly #speedChoices;
  readonly #soundToggle: HTMLButtonElement;
  readonly #badges = element("div", "badges");
  readonly #extra = element("div", "toolbar-extra");
  readonly #table = element("div", "table");
  readonly #opponents = element("div", "opponents");
  readonly #street = element("strong", "street");
  readonly #pot = element("strong", "pot");
  readonly #pots = element("div", "pots");
  readonly #board = element("div", "board");
  readonly #status = element("div", "status");
  readonly #player = element("div", "player");
  readonly #controls = element("div", "controls");
  readonly #history = element("ol", "history");
  readonly #overlay = element("div", "overlay");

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
    const toolbar = element("div", "toolbar");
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
    );
    this.setMuted(initialMuted);
    this.#prefs.append(this.#speedPicker, this.#soundToggle);
    toolbar.append(this.#picker, this.#restart, this.#prefs, this.#badges, this.#extra);

    const stage = element("div", "stage");
    const center = element("div", "center");
    this.#status.setAttribute("role", "status");
    center.append(this.#street, this.#pot, this.#pots, this.#board, this.#status);
    this.#table.append(this.#opponents, center);

    const panel = element("div", "player-panel");
    const log = element("div", "log");
    log.append(element("strong", "log-title", labels.log), this.#history);
    panel.append(this.#player, this.#controls, log);
    stage.append(this.#table, panel, this.#overlay);
    this.#root.append(toolbar, stage, element("p", "shortcuts", labels.shortcuts));
    for (const node of [
      this.#root,
      this.#speedPicker,
      this.#extra,
      this.#street,
      this.#pot,
      this.#overlay,
    ]) {
      node.dataset.testid = node.className;
    }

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
    this.#soundToggle.replaceChildren(soundIcon(muted), element("span", "sound-label", label));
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
      element("span", "hand", `${labels.hand} #${view.handNumber}`),
      element("span", "blinds", `${labels.blinds} ${config.smallBlind}/${config.bigBlind}`),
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
        this.#pots.append(element("span", "pot-share", `${name} ${amount}`));
      }
    }

    this.#board.replaceChildren();
    for (let index = 0; index < 5; index++) {
      const card = view.communityCards[index];
      this.#board.append(
        card
          ? renderCard(card, winningCards, dealtByIndex.get(index), transition.settlementDelayMs)
          : element("span", "empty-card"),
      );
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
      this.#controls.append(
        button(
          "next-hand",
          labels.nextHand,
          () => {
            this.#playClick();
            this.#callbacks.onNextHand();
          },
          signal,
        ),
      );
    } else if (result === null && view.viewerSeatId && view.viewerSeatId === view.actingSeatId) {
      const onAction = (action: PlayerAction) => this.#callbacks.onAction(action);
      this.#controls.append(
        renderActions(view, legalActions, labels, onAction, this.#playClick, signal),
      );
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
    const selector = shortcuts.get(key);
    const action =
      key === "m"
        ? this.#soundToggle
        : selector && this.#controls.querySelector<HTMLButtonElement>(selector);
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
      this.#history.append(element("li", "empty-log", labels.emptyLog));
    }

    for (const [index, entry] of log.slice(-5).reverse().entries()) {
      const line = element("li", "entry");
      line.classList.toggle("holdem-entry--latest", index === 0 && latestAction !== null);
      line.append(
        element("span", "log-street", labels.streets[entry.street]),
        element("span", "name", entry.actorName),
        element("span", "decision", decisionText(entry, labels)),
      );
      this.#history.append(line);
    }
  }
}
