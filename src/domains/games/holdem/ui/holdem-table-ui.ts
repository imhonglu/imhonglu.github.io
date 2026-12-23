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

const buttonBase = [
  "cursor-pointer py-[0.45rem] wrap-anywhere",
  "transition-[transform,color,background-color,border-color,box-shadow] duration-(--duration-normal) ease-[ease]",
  "enabled:hover:border-ink enabled:hover:shadow-[inset_0_0_0_1px_currentColor]",
  "enabled:active:translate-y-px enabled:active:scale-[0.975]",
  "disabled:cursor-default disabled:border-line disabled:bg-panel disabled:text-ink-muted",
].join(" ");
const standardButton = `${buttonBase} min-h-[44px] min-w-0 rounded-md border px-3.5 font-semibold`;
const segmentButton = [
  buttonBase,
  "min-h-[38px] min-w-[42px] rounded-sm border border-transparent bg-transparent px-2 font-semibold text-ink-muted",
  "aria-pressed:bg-ink aria-pressed:text-canvas",
  "mobile:min-h-[44px] mobile:min-w-[44px] [@media(max-width:640px)]:flex-auto",
].join(" ");

/** Button variants shared by the table and its multiplayer controls. */
export const holdemButtons = {
  secondary: `${standardButton} border-control bg-elevated text-ink`,
  primary: `${standardButton} border-ink bg-ink text-canvas`,
  segment: segmentButton,
  track: "flex flex-wrap items-center gap-0.5 rounded-md bg-panel p-[3px]",
};

const actionButton = `${buttonBase} min-h-[48px] min-w-0 flex-auto rounded-md px-2.5 [@media(max-width:640px)]:px-1.5 [@media(max-width:640px)]:text-[0.8125rem]`;
const checkOrCall = `${actionButton} border border-control bg-elevated font-semibold text-ink`;
const compactRow = "flex flex-wrap items-center gap-2 [@media(max-width:640px)]:gap-1.5";
const badge = "rounded-pill px-3 py-[0.35rem]";
const toolbarBadge = `${badge} bg-panel [@media(max-width:640px)]:px-2`;
const marker =
  "inline-grid size-5.5 flex-none place-items-center rounded-full text-[0.6875rem] font-extrabold [@media(max-width:640px)]:size-4.5 [@media(max-width:640px)]:text-[0.625rem]";
const blind = `holdem-blind ${marker} border border-line-strong bg-panel`;
const opponentSeat = [
  "max-w-48 flex-[1_1_6.5rem] flex-col gap-2.5 px-1.5 py-3",
  "[@media(max-width:640px)]:max-w-36 [@media(max-width:640px)]:basis-[28%] [@media(max-width:640px)]:gap-2",
  "[@media(max-width:640px)]:px-1 [@media(max-width:640px)]:py-2 [@media(max-width:640px)]:text-xs/[1.4]",
].join(" ");
const seatRow =
  "flex max-w-full items-center justify-center gap-1.5 [@media(max-width:640px)]:gap-1";
const seatDetails = `${seatRow} flex-wrap gap-y-1`;
const chipAmount = "inline-flex items-center gap-[0.4em]";
const panelFrame = "rounded-lg border border-line-strong";
const hideInLobby = "group-has-[.holdem-p2p-card]/app:hidden";

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function button(
  name: string,
  label: string,
  onClick: () => void,
  signal: AbortSignal,
  classes: string,
) {
  const control = element("button", `holdem-${name} ${classes}`, label);
  control.type = "button";
  control.dataset.testid = `holdem-${name}`;
  control.addEventListener("click", onClick, { signal });
  return control;
}

function soundIcon(muted: boolean) {
  const icon = element(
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
  const seatLayout = isOpponent
    ? opponentSeat
    : "min-h-32 gap-2.5 p-3 [@media(max-width:640px)]:min-h-0 [@media(max-width:640px)]:gap-5 [@media(max-width:640px)]:p-2.5";
  const isActive = seat.id === view.actingSeatId;
  const emphasis =
    isActive || isWinner ? "border-ink [box-shadow:0_0_0_1px_var(--ink)]" : "border-line";
  const root = element(
    "div",
    `holdem-seat flex items-center justify-center rounded-lg border bg-elevated ${seatLayout} ${emphasis}`,
  );
  root.classList.toggle("holdem-seat--active", isActive);
  root.classList.toggle("holdem-seat--folded", seat.hasFolded);
  root.classList.toggle("holdem-seat--winner", isWinner);
  if (isWinner && transition.settlementDelayMs > 0) {
    root.style.setProperty("--settle-delay", `${transition.settlementDelayMs}ms`);
  }

  const heading = element("div", `holdem-seat-heading ${seatDetails} w-full`);
  heading.append(element("strong", "holdem-name truncate", seat.name));
  if (view.seats[view.buttonIndex]?.id === seat.id) {
    heading.append(element("span", `holdem-dealer ${marker} bg-ink text-canvas`, labels.dealer));
  }
  if (seat.id === view.smallBlindSeatId) {
    heading.append(element("span", blind, labels.smallBlind));
  }
  if (seat.id === view.bigBlindSeatId) {
    heading.append(element("span", blind, labels.bigBlind));
  }

  const cards = element("div", `holdem-hole ${seatRow}`);
  cards.classList.toggle("flex-none", !isOpponent);
  cards.classList.toggle("opacity-40", seat.hasFolded);
  for (let index = 0; index < seat.holeCardCount; index++) {
    const card = seat.holeCards?.[index] ?? null;
    const delayMs = transition.isNewHand ? index * 80 : undefined;
    cards.append(renderCard(card, winningCards, delayMs, transition.settlementDelayMs, isOpponent));
  }

  const stack = element("strong", `holdem-stack ${chipAmount}`, String(seat.stack));
  stack.classList.toggle("holdem-stack--changed", transition.changedStackSeatIds.includes(seat.id));
  stack.setAttribute("aria-label", `${labels.stack} ${seat.stack}`);
  const info = element("div", `holdem-seat-info ${seatDetails}`);
  info.classList.toggle("flex-col", !isOpponent);
  info.append(heading, stack);
  if (isActive && isOpponent && view.result === null) {
    root.classList.add("holdem-seat--thinking");
    const thinking = element(
      "span",
      "holdem-thinking inline-flex items-center gap-[3px] p-1 text-ink-muted",
    );
    for (let index = 0; index < 3; index++) {
      const dot = document.createElement("span");
      dot.className = "size-1 rounded-full bg-current";
      dot.setAttribute("aria-hidden", "true");
      thinking.append(dot);
    }
    thinking.append(element("span", "holdem-sr-only sr-only", labels.thinking));
    info.append(thinking);
  }
  const { latestAction } = transition;
  if (latestAction?.actorId === seat.id) {
    root.classList.add("holdem-seat--acted");
    const calloutStyle =
      latestAction.action.type === "all-in"
        ? "holdem-callout--allin scale-[1.06] border border-canvas font-extrabold ring-1 ring-ink"
        : "font-bold";
    const callout = element(
      "span",
      `holdem-callout inline-block max-w-full rounded-pill bg-ink px-[0.55rem] py-[0.15rem] text-[0.72rem] text-canvas ${calloutStyle}`,
      decisionText(latestAction, labels),
    );
    callout.dataset.testid = "holdem-action-callout";
    info.append(callout);
  }
  if (seat.streetBet > 0 && view.result === null) {
    info.append(
      element(
        "span",
        "holdem-commitment text-xs/[1.4] text-ink-muted",
        `${labels.actions.bet} ${seat.streetBet}`,
      ),
    );
  }
  if (isWinner) {
    info.append(
      element(
        "strong",
        "holdem-winnings text-xs/[1.4]",
        `${labels.winner} +${view.result?.payouts[seat.id]}`,
      ),
    );
  } else if (seat.isSittingOut || seat.hasFolded || seat.isAllIn) {
    const state = seat.isSittingOut
      ? labels.sittingOut
      : seat.hasFolded
        ? labels.folded
        : labels.actions["all-in"];
    info.append(element("span", "holdem-seat-state text-xs/[1.4] text-ink-muted", state));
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
  const actions = element(
    "div",
    "holdem-actions grid grid-cols-1 gap-3 [@media(max-width:640px)]:gap-1.5",
  );
  const row = element("div", `holdem-buttons ${compactRow}`);
  const { canFold, canCheck, callAmount, canBet, canRaise, minBetTo, maxBetTo, canAllIn } = legal;
  if (canFold) {
    row.append(
      button(
        "action-fold",
        labels.actions.fold,
        () => onAction({ type: "fold" }),
        signal,
        `${actionButton} border border-control bg-transparent font-semibold text-ink-muted`,
      ),
    );
  }
  if (canCheck) {
    row.append(
      button(
        "action-check",
        labels.actions.check,
        () => onAction({ type: "check" }),
        signal,
        checkOrCall,
      ),
    );
  } else if (callAmount > 0) {
    row.append(
      button(
        "action-call",
        `${labels.actions.call} ${callAmount}`,
        () => onAction({ type: "call" }),
        signal,
        checkOrCall,
      ),
    );
  }

  if (canBet || canRaise) {
    const type = canBet ? "bet" : "raise";
    const title = canBet ? labels.actions.bet : labels.raiseTo;
    const slider = element(
      "input",
      "holdem-slider h-[44px] flex-[1_1_5rem] cursor-pointer accent-ink",
    );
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
      `${actionButton} border border-ink bg-ink font-semibold text-canvas`,
    );
    const update = () => {
      submit.textContent = `${title} ${slider.value}`;
    };
    slider.addEventListener("input", update, { signal });
    update();

    const sizing = element("div", `holdem-sizing ${compactRow}`);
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
          `${buttonBase} min-h-[44px] min-w-[44px] rounded-md border border-transparent bg-panel px-2.5 font-semibold text-ink`,
        ),
      );
    }
    actions.append(sizing);
    row.append(submit);
  }

  if (canAllIn) {
    row.append(
      button(
        "action-allin",
        labels.actions["all-in"],
        () => onAction({ type: "all-in" }),
        signal,
        `${actionButton} border-2 border-ink bg-panel font-extrabold text-ink shadow-[inset_0_0_0_2px_var(--panel),inset_0_0_0_3px_var(--ink)]`,
      ),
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
  readonly #root = element(
    "div",
    [
      "holdem-app group/app mx-auto flex min-h-[calc(100dvh-var(--nav-height))] w-full max-w-app min-w-0 flex-col gap-3.5",
      "bg-canvas px-[clamp(0.75rem,2vw,1.25rem)] py-[clamp(0.625rem,1.5vw,1rem)]",
      "text-sm/[1.4] wrap-anywhere text-ink tabular-nums [&_*:not(button)]:min-w-0",
      "[@media(max-width:640px)]:gap-2.5 [@media(max-width:640px)]:p-2.5",
    ].join(" "),
  );
  readonly #picker = element(
    "div",
    `holdem-seat-count ${holdemButtons.track} [@media(max-width:640px)]:flex-auto`,
  );
  readonly #choices;
  readonly #restart: HTMLButtonElement;
  readonly #prefs = element(
    "div",
    "holdem-prefs flex flex-wrap items-center gap-2 [@media(max-width:640px)]:w-full",
  );
  readonly #speedPicker = element(
    "div",
    `holdem-speed ${holdemButtons.track} [@media(max-width:640px)]:flex-auto`,
  );
  readonly #speedChoices;
  readonly #soundToggle: HTMLButtonElement;
  readonly #badges = element(
    "div",
    `holdem-badges ${hideInLobby} ms-auto flex flex-wrap items-center gap-2 font-semibold text-ink-muted [@media(max-width:640px)]:mx-auto [@media(max-width:640px)]:text-xs/[1.4]`,
  );
  readonly #extra = element(
    "div",
    `holdem-toolbar-extra ${compactRow} max-w-full justify-between empty:hidden has-[.holdem-p2p-bar]:flex-auto [@media(max-width:640px)]:flex-auto`,
  );
  readonly #table = element(
    "div",
    `holdem-table ${panelFrame} flex flex-1 flex-col justify-evenly gap-4 bg-panel p-[clamp(0.875rem,2vw,1.5rem)] text-center [@media(max-width:640px)]:gap-3.5 [@media(max-width:640px)]:px-2 [@media(max-width:640px)]:py-3.5`,
  );
  readonly #opponents = element(
    "div",
    "holdem-opponents flex flex-wrap justify-center gap-3 [@media(max-width:640px)]:gap-1.5",
  );
  readonly #street = element(
    "strong",
    "holdem-street text-xs/[1.4] tracking-[0.1em] text-ink-muted uppercase",
  );
  readonly #pot = element(
    "strong",
    `holdem-pot ${chipAmount} text-[clamp(1.5rem,3vw,2rem)] leading-[1.2] tabular-nums`,
  );
  readonly #pots = element(
    "div",
    "holdem-pots flex flex-wrap items-center justify-center gap-2 empty:hidden",
  );
  readonly #board = element(
    "div",
    "holdem-board my-2.5 grid w-full max-w-100 grid-cols-5 gap-[clamp(0.375rem,1vw,0.75rem)] [@media(max-width:640px)]:my-1.5",
  );
  readonly #status = element(
    "div",
    "holdem-status rounded-lg border border-line bg-elevated px-5 py-2 text-[0.9375rem] font-semibold text-balance [&.holdem-status--settled]:bg-ink [&.holdem-status--settled]:text-canvas",
  );
  readonly #player = element("div", "holdem-player empty:hidden");
  readonly #controls = element(
    "div",
    "holdem-controls [@media(max-width:640px)]:empty:hidden [.holdem-player:empty+&]:empty:hidden",
  );
  readonly #history = element("ol", "holdem-history mt-2 grid gap-1");
  readonly #overlay = element(
    "div",
    "holdem-overlay absolute inset-0 z-1 grid grid-cols-1 place-items-center overflow-auto rounded-lg bg-ink/35 p-3 backdrop-blur-[4px] empty:hidden *:max-w-full",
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
    const toolbar = element(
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
        segmentButton,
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
        segmentButton,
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
      `${buttonBase} inline-flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-md border border-control bg-elevated px-2.5 font-semibold text-ink-muted aria-pressed:text-ink`,
    );
    this.setMuted(initialMuted);
    this.#prefs.append(this.#speedPicker, this.#soundToggle);
    toolbar.append(this.#picker, this.#restart, this.#prefs, this.#badges, this.#extra);

    // The room card sets the stage height while the table stays behind it.
    const stage = element(
      "div",
      [
        "holdem-stage relative flex flex-1 flex-col gap-4 [@media(max-width:640px)]:gap-2.5",
        "has-[.holdem-p2p-card]:grid has-[.holdem-p2p-card]:grid-cols-1",
        "has-[.holdem-p2p-card]:*:relative has-[.holdem-p2p-card]:*:[grid-area:1/1]",
      ].join(" "),
    );
    const center = element("div", "holdem-center grid grid-cols-1 justify-items-center gap-1.5");
    this.#status.setAttribute("role", "status");
    center.append(this.#street, this.#pot, this.#pots, this.#board, this.#status);
    this.#table.append(this.#opponents, center);

    // Tailwind max-* excludes the breakpoint itself. Keep the original inclusive grid changes.
    const panel = element(
      "div",
      [
        `holdem-player-panel ${panelFrame} ${hideInLobby} grid items-center gap-4 bg-elevated p-4`,
        "grid-cols-[minmax(13rem,1fr)_minmax(20rem,1.7fr)_minmax(14rem,1fr)] has-[.holdem-player:empty]:grid-cols-1",
        "max-[960px]:grid-cols-[13rem_minmax(0,1fr)] [@media(width:960px)]:grid-cols-[13rem_minmax(0,1fr)]",
        "max-[640px]:grid-cols-1 [@media(width:640px)]:grid-cols-1",
        "[@media(max-width:640px)]:gap-2.5 [@media(max-width:640px)]:p-2.5",
      ].join(" "),
    );
    const log = element(
      "div",
      [
        "holdem-log self-stretch border-s border-line ps-4",
        "[@media(max-width:960px)]:col-span-full [@media(max-width:960px)]:border-s-0 [@media(max-width:960px)]:border-t",
        "[@media(max-width:960px)]:ps-0 [@media(max-width:960px)]:pt-2.5",
      ].join(" "),
    );
    log.append(element("strong", "holdem-log-title", labels.log), this.#history);
    panel.append(this.#player, this.#controls, log);
    stage.append(this.#table, panel, this.#overlay);
    this.#root.append(
      toolbar,
      stage,
      element(
        "p",
        `holdem-shortcuts ${hideInLobby} text-center text-xs/[1.4] text-ink-muted`,
        labels.shortcuts,
      ),
    );
    for (const [node, testId] of [
      [this.#root, "holdem-app"],
      [this.#speedPicker, "holdem-speed"],
      [this.#extra, "holdem-toolbar-extra"],
      [this.#street, "holdem-street"],
      [this.#pot, "holdem-pot"],
      [this.#overlay, "holdem-overlay"],
    ] satisfies [HTMLElement, string][]) {
      node.dataset.testid = testId;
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
    this.#soundToggle.replaceChildren(
      soundIcon(muted),
      element("span", "holdem-sound-label", label),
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
      element("span", `holdem-hand ${toolbarBadge}`, `${labels.hand} #${view.handNumber}`),
      element(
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
          element(
            "span",
            `holdem-pot-share ${badge} bg-elevated text-ink-muted`,
            `${name} ${amount}`,
          ),
        );
      }
    }

    this.#board.replaceChildren();
    for (let index = 0; index < 5; index++) {
      const card = view.communityCards[index];
      this.#board.append(
        card
          ? renderCard(card, winningCards, dealtByIndex.get(index), transition.settlementDelayMs)
          : element(
              "span",
              "holdem-empty-card flex aspect-5/7 w-full rounded-sm border border-dashed border-line-strong bg-canvas/40",
            ),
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
          `${holdemButtons.primary} w-full`,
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
      this.#history.append(element("li", "holdem-empty-log text-ink-muted", labels.emptyLog));
    }

    for (const [index, entry] of log.slice(-5).reverse().entries()) {
      const entryStyle =
        index === 0 && latestAction !== null
          ? "holdem-entry--latest font-semibold text-ink"
          : "text-ink-muted";
      const line = element(
        "li",
        `holdem-entry grid grid-cols-[4.5rem_1fr_auto] gap-1 ${entryStyle}`,
      );
      line.append(
        element("span", "holdem-log-street", labels.streets[entry.street]),
        element("span", "holdem-name truncate", entry.actorName),
        element("span", "holdem-decision", decisionText(entry, labels)),
      );
      this.#history.append(line);
    }
  }
}
