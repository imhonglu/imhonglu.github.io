// cspell:words allin keycap valuetext
import type { LegalActions, PlayerAction, SeatTableView } from "../types/game.ts";
import { createElement } from "./create-element.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";

/** Controls for one turn and the buttons its keyboard shortcuts can activate. */
export interface RenderedActions {
  readonly element: HTMLElement;
  readonly shortcuts: Partial<Record<"f" | "c" | "r", HTMLButtonElement>>;
}

/** Renders legal decisions and binds their listeners to the current turn's signal. */
export function renderActions(
  view: SeatTableView,
  legal: LegalActions,
  labels: HoldemLabels,
  onAction: (action: PlayerAction) => void,
  onPreset: () => void,
  signal: AbortSignal,
): RenderedActions {
  const element = createElement("div", "holdem-actions grid grid-cols-1 gap-3 max-sm:gap-1.5");
  const row = createElement(
    "div",
    "holdem-buttons flex flex-wrap items-center gap-2 max-sm:gap-1.5",
  );
  const shortcuts: RenderedActions["shortcuts"] = {};
  const { canFold, canCheck, callAmount, canBet, canRaise, minBetTo, maxBetTo, canAllIn } = legal;

  function button(
    name: string,
    label: string,
    classes: string,
    onClick: () => void,
    actionType?: PlayerAction["type"],
  ) {
    const control = createElement("button", `holdem-${name} ${classes}`, label, name);
    control.type = "button";
    if (actionType) {
      control.dataset.term = `action:${actionType}`;
      control.dataset.termMode = "hover";
    }
    control.addEventListener("click", onClick, { signal });
    return control;
  }

  /** Keeps the visual shortcut separate from the button's text and accessible name. */
  function addAction(
    key: keyof RenderedActions["shortcuts"],
    type: PlayerAction["type"],
    label: string,
    classes: string,
    onClick: () => void,
  ) {
    const name = type === "raise" ? "action-bet" : `action-${type}`;
    const control = button(name, "", classes, onClick, type);
    const caption = createElement("span", "holdem-action-label", label);
    const keycap = createElement(
      "kbd",
      "holdem-keycap ms-1.5 inline-flex items-center rounded-xs border border-current/30 px-1 py-0.5 font-mono text-xs leading-none opacity-75 max-sm:hidden sm:after:content-[attr(data-shortcut)]",
    );
    keycap.dataset.shortcut = key.toUpperCase();
    // Keep the translucent keycap legible on the muted fold button.
    keycap.classList.toggle("text-ink", key === "f");
    keycap.setAttribute("aria-hidden", "true");
    control.append(caption, keycap);
    shortcuts[key] = control;
    row.append(control);
    return caption;
  }

  if (canFold) {
    addAction("f", "fold", labels.actions.fold, holdemButtons.ghost, () =>
      onAction({ type: "fold" }),
    );
  }

  if (canCheck || callAmount > 0) {
    const type = canCheck ? "check" : "call";
    const label = canCheck ? labels.actions.check : `${labels.actions.call} ${callAmount}`;
    addAction("c", type, label, holdemButtons.checkOrCall, () => onAction({ type }));
  }

  if (canBet || canRaise) {
    const type = canBet ? "bet" : "raise";
    const title = canBet ? labels.actions.bet : labels.raiseTo;
    const slider = createElement(
      "input",
      "holdem-slider h-[44px] min-w-0 flex-1 cursor-pointer accent-ink",
    );
    slider.type = "range";
    slider.min = String(minBetTo);
    slider.max = String(maxBetTo);
    slider.value = slider.min;
    slider.setAttribute("aria-label", title);

    const streetBet = view.seats.find(({ id }) => id === view.viewerSeatId)?.streetBet ?? 0;
    const delta =
      canRaise && streetBet > 0
        ? createElement(
            "span",
            "holdem-sizing-delta shrink-0 text-xs text-ink-muted tabular-nums max-sm:hidden",
          )
        : null;
    const submitLabel = addAction(
      "r",
      type,
      "",
      `${holdemButtons.action} border border-ink bg-ink font-semibold text-canvas`,
      () => onAction({ type, amount: slider.valueAsNumber }),
    );
    const update = () => {
      const total = slider.valueAsNumber;
      submitLabel.textContent = `${title} ${total}`;
      if (delta) {
        delta.textContent = `${labels.addChipsPrefix}${total - streetBet}${labels.addChipsSuffix}`;
        slider.title = `${submitLabel.textContent} (${delta.textContent})`;
        slider.setAttribute("aria-valuetext", slider.title);
      }
    };
    slider.addEventListener("input", update, { signal });
    update();

    const sizing = createElement(
      "div",
      "holdem-sizing flex flex-nowrap items-center gap-2 max-sm:gap-1.5",
    );
    sizing.append(slider);
    if (delta) {
      sizing.append(delta);
    }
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
          `${holdemButtons.base} min-h-[44px] min-w-[44px] shrink-0 rounded-md border border-transparent bg-panel px-2.5 font-semibold text-ink`,
          () => {
            onPreset();
            slider.value = String(Math.min(maxBetTo, Math.max(minBetTo, amount)));
            update();
          },
        ),
      );
    }
    element.append(sizing);
  }

  if (canAllIn) {
    row.append(
      button(
        "action-allin",
        labels.actions["all-in"],
        `${holdemButtons.action} border-2 border-danger bg-danger-surface font-extrabold text-danger shadow-[inset_0_0_0_2px_var(--danger-surface),inset_0_0_0_3px_var(--danger)] enabled:hover:border-danger enabled:hover:bg-danger enabled:hover:text-canvas enabled:hover:shadow-none`,
        () => onAction({ type: "all-in" }),
        "all-in",
      ),
    );
  }

  element.append(row);
  return { element, shortcuts };
}
