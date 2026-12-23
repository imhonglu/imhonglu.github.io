// cspell:words allin
import type { LegalActions, PlayerAction, PublicSeatView, SeatTableView } from "../types/game.ts";
import { createCardElement } from "./create-card-element.ts";
import { formatCardCode } from "./format-card-code.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";

import "./holdem.css";

/** Decisions sent to the controller that owns the match. */
export interface HoldemTableUiCallbacks {
  readonly onAction: (action: PlayerAction) => void;
  readonly onNextHand: () => void;
  readonly onNewMatch: () => void;
  readonly onSeatCountChange?: (seatCount: 2 | 4 | 6) => void;
}

/** Initial table language, seat selection and controller callbacks. */
export interface HoldemTableUiOptions {
  /** @defaultValue `"en"` */
  readonly locale?: string;
  /** @defaultValue `2` */
  readonly initialSeatCount?: 2 | 4 | 6;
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
}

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

/** Renders one seat without inferring cards that the projection withheld. */
function renderSeat(
  seat: PublicSeatView,
  view: SeatTableView,
  labels: HoldemLabels,
  winningCards: ReadonlySet<string>,
) {
  const isCompact = seat.id === view.viewerSeatId ? false : true;
  const isWinner = view.result?.winners.includes(seat.id) ?? false;
  const root = element("div", "seat");
  root.classList.toggle("holdem-seat--active", seat.id === view.actingSeatId);
  root.classList.toggle("holdem-seat--folded", seat.hasFolded);
  root.classList.toggle("holdem-seat--winner", isWinner);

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
    cards.append(
      createCardElement(card, {
        isCompact,
        isWinner: card === null ? false : winningCards.has(formatCardCode(card)),
      }),
    );
  }

  const stack = element("strong", "stack", String(seat.stack));
  stack.setAttribute("aria-label", `${labels.stack} ${seat.stack}`);
  const info = element("div", "seat-info");
  info.append(heading, stack);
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
  readonly #root = element("div", "app");
  readonly #picker = element("div", "seat-count");
  readonly #choices;
  readonly #restart: HTMLButtonElement;
  readonly #badges = element("div", "badges");
  readonly #extra = element("div", "toolbar-extra");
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
    const { callbacks } = options;
    this.#callbacks = callbacks;
    this.#labels = getHoldemLabels(options.locale);
    const labels = this.#labels;
    const { signal } = this.#lifetime;

    this.#root.lang = labels.locale;
    const toolbar = element("div", "toolbar");
    this.#picker.setAttribute("role", "group");
    this.#picker.setAttribute("aria-label", labels.seatCount);
    this.#choices = seatCounts.map((count) => {
      const choice = button(
        `seat-count-${count}`,
        labels.seats[count],
        () => callbacks.onSeatCountChange?.(count),
        signal,
      );
      choice.setAttribute("aria-pressed", String(count === (options.initialSeatCount ?? 2)));
      choice.disabled = callbacks.onSeatCountChange === undefined;
      this.#picker.append(choice);
      return { count, choice };
    });
    this.#restart = button("new-match", labels.newMatch, () => callbacks.onNewMatch(), signal);
    toolbar.append(this.#picker, this.#restart, this.#badges, this.#extra);

    const stage = element("div", "stage");
    const table = element("div", "table");
    const center = element("div", "center");
    this.#status.setAttribute("role", "status");
    center.append(this.#street, this.#pot, this.#pots, this.#board, this.#status);
    table.append(this.#opponents, center);

    const panel = element("div", "player-panel");
    const log = element("div", "log");
    log.append(element("strong", "log-title", labels.log), this.#history);
    panel.append(this.#player, this.#controls, log);
    stage.append(table, panel, this.#overlay);
    this.#root.append(toolbar, stage, element("p", "shortcuts", labels.shortcuts));
    for (const node of [this.#root, this.#extra, this.#street, this.#pot, this.#overlay]) {
      node.dataset.testid = node.className;
    }

    container.append(this.#root);
    window.addEventListener("keydown", (event) => this.#handleShortcut(event), { signal });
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
      area.append(renderSeat(seat, view, labels, winningCards));
    }

    this.#street.textContent = labels.streets[view.street];
    this.#pot.textContent = `${labels.pot} ${result?.potAwarded ?? view.pot}`;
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
          ? createCardElement(card, { isWinner: winningCards.has(formatCardCode(card)) })
          : element("span", "empty-card"),
      );
    }
    this.#status.textContent = options.statusMessage ?? tableStatus(view, labels);

    this.#controls.replaceChildren();
    const { signal } = this.#turn;
    if (result && view.matchWinnerId === null && canAdvanceHand) {
      this.#controls.append(
        button("next-hand", labels.nextHand, () => this.#callbacks.onNextHand(), signal),
      );
    } else if (result === null && view.viewerSeatId && view.viewerSeatId === view.actingSeatId) {
      const onAction = (action: PlayerAction) => this.#callbacks.onAction(action);
      this.#controls.append(renderActions(view, legalActions, labels, onAction, signal));
    }

    this.#renderHistory(view.log);
  }

  /** Removes the table and permanently stops rendering and input. */
  dispose(): void {
    this.#turn.abort();
    this.#lifetime.abort();
    this.#root.remove();
  }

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

    const selector = shortcuts.get(event.key.toLowerCase());
    const action = selector && this.#controls.querySelector<HTMLButtonElement>(selector);
    if (action && action.disabled === false) {
      event.preventDefault();
      action.click();
    }
  }

  /** Lists the five most recent decisions with their street and chip amount. */
  #renderHistory(log: SeatTableView["log"]) {
    const labels = this.#labels;
    this.#history.replaceChildren();
    if (log.length === 0) {
      this.#history.append(element("li", "empty-log", labels.emptyLog));
    }

    for (const { action, actorName, chipsDelta, street } of log.slice(-5).reverse()) {
      const amount = "amount" in action ? action.amount : chipsDelta;
      const line = element("li", "entry");
      line.append(
        element("span", "log-street", labels.streets[street]),
        element("span", "name", actorName),
        element(
          "span",
          "decision",
          `${labels.actions[action.type]}${amount > 0 ? ` ${amount}` : ""}`,
        ),
      );
      this.#history.append(line);
    }
  }
}
