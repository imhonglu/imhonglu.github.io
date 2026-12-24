// cspell:words allin
import type { PublicSeatView, SeatTableView } from "../types/game.ts";
import { createCardElement } from "./create-card-element.ts";
import { createElement } from "./create-element.ts";
import type { TableTransition } from "./describe-table-transition.ts";
import { formatCardCode } from "./format-card-code.ts";
import { formatDecisionText } from "./format-decision-text.ts";
import type { HoldemLabels, HoldemTermKey } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";

const marker =
  "inline-grid size-5.5 flex-none cursor-help place-items-center rounded-full text-xs leading-none font-bold max-sm:size-5";
const blind = `holdem-blind ${marker} border border-line-strong bg-panel`;
const opponentSeat = [
  "flex max-w-48 min-w-0 flex-[1_1_6.5rem] flex-col justify-center gap-1.5 px-1.5 py-1.5",
  "max-sm:max-w-36 max-sm:basis-[28%] max-sm:px-1 max-sm:text-xs/[1.4]",
].join(" ");
const viewerSeat =
  "grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-3.5 py-2 max-sm:gap-2.5 max-sm:p-2.5";
// Reserve the 5:7 card sizes from createCardElement even when the seat sits out.
const opponentCards =
  "h-[3.15rem] w-19.5 max-sm:h-[calc(clamp(1.75rem,8vw,2.25rem)*7/5)] max-sm:w-[calc(clamp(1.75rem,8vw,2.25rem)*2+0.25rem)]";
const viewerCards = [
  "h-[calc(clamp(3.125rem,5vw,4.5rem)*7/5)] w-[calc(clamp(3.125rem,5vw,4.5rem)*2+0.375rem)]",
  "max-sm:h-[calc(3.625rem*7/5)] max-sm:w-30",
].join(" ");
const seatRow = "flex max-w-full flex-nowrap items-center justify-center gap-1.5 max-sm:gap-1";

/** Gives each abbreviated position marker a localized name and tooltip. */
function createMarker(classes: string, label: string, title: string, termKey: HoldemTermKey) {
  const badge = createElement("button", classes, label);
  badge.type = "button";
  badge.dataset.term = termKey;
  badge.setAttribute("aria-label", title);
  return badge;
}

/** Optional in-play hand hint highlight and summary badge for the viewer's seat. */
export interface RenderSeatHintOptions {
  readonly hintedCards?: ReadonlySet<string>;
  readonly handBadge?: string | null;
  readonly handTermKey?: HoldemTermKey | null;
}

/** Renders one seat without inferring cards that the projection withheld. */
export function renderSeat(
  seat: PublicSeatView,
  view: SeatTableView,
  labels: HoldemLabels,
  winningCards: ReadonlySet<string>,
  transition: TableTransition,
  hint?: RenderSeatHintOptions,
): HTMLElement {
  const { settlementDelayMs, latestAction } = transition;
  const isOpponent = seat.id !== view.viewerSeatId;
  const isWinner = view.result?.winners.includes(seat.id) ?? false;
  const isDimmed = !isWinner && (seat.hasFolded || seat.isSittingOut);
  const seatLayout = isOpponent ? opponentSeat : viewerSeat;
  const isActive = seat.id === view.actingSeatId;
  const emphasis = isWinner
    ? "border-positive [box-shadow:0_0_0_1px_var(--positive)]"
    : isActive
      ? "border-caution [box-shadow:0_0_0_1px_var(--caution)]"
      : "border-line";
  const root = createElement(
    "div",
    `holdem-seat items-center rounded-lg border bg-elevated ${seatLayout} ${emphasis}`,
  );
  root.classList.toggle("holdem-seat--active", isActive);
  root.classList.toggle("holdem-seat--folded", seat.hasFolded);
  root.classList.toggle("opacity-65", isDimmed);
  if (isWinner) {
    root.classList.add(
      "holdem-seat--winner",
      "motion-safe:animate-[holdem-seat-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    );
    if (settlementDelayMs > 0) {
      root.style.setProperty("--settle-delay", `${settlementDelayMs}ms`);
    }
  }

  const heading = createElement("div", `holdem-seat-heading ${seatRow} h-5.5 w-full max-sm:h-5`);
  heading.append(createElement("strong", "holdem-name truncate", seat.name));
  if (view.seats[view.buttonIndex]?.id === seat.id) {
    heading.append(
      createMarker(
        `holdem-dealer ${marker} border border-caution bg-caution-surface ${isDimmed ? "text-ink" : "text-caution"}`,
        labels.dealer,
        labels.dealerTitle,
        "table:dealer",
      ),
    );
  }
  if (seat.id === view.smallBlindSeatId) {
    heading.append(
      createMarker(blind, labels.smallBlind, labels.smallBlindTitle, "table:small-blind"),
    );
  }
  if (seat.id === view.bigBlindSeatId) {
    heading.append(createMarker(blind, labels.bigBlind, labels.bigBlindTitle, "table:big-blind"));
  }

  const cards = createElement(
    "div",
    `holdem-hole ${seatRow} ${isOpponent ? opponentCards : viewerCards}`,
  );
  cards.classList.toggle("opacity-40", seat.hasFolded);
  for (let index = 0; index < seat.holeCardCount; index++) {
    const card = seat.holeCards?.[index] ?? null;
    const delayMs = transition.isNewHand ? index * 80 : undefined;
    const cardWinner = card !== null && winningCards.has(formatCardCode(card));
    const face = createCardElement(card, {
      isCompact: isOpponent,
      isWinner: cardWinner,
      isHinted:
        !isOpponent &&
        !cardWinner &&
        card !== null &&
        (hint?.hintedCards?.has(formatCardCode(card)) ?? false),
      isDealt: delayMs !== undefined,
    });
    if (delayMs !== undefined) {
      face.style.setProperty("--deal-delay", `${delayMs}ms`);
    }
    if (cardWinner && settlementDelayMs > 0) {
      face.style.setProperty("--settle-delay", `${settlementDelayMs}ms`);
    }
    cards.append(face);
  }

  const stack = createElement(
    "strong",
    `holdem-stack h-5 w-full justify-center whitespace-nowrap max-sm:h-4.5 ${holdemButtons.chipAmount}`,
    String(seat.stack),
  );
  if (transition.changedStackSeatIds.includes(seat.id)) {
    stack.classList.add(
      "holdem-stack--changed",
      "motion-safe:animate-[holdem-value-pulse_var(--duration-slow)_var(--ease-out)]",
    );
  }
  stack.setAttribute("aria-label", `${labels.stack} ${seat.stack}`);

  const actionSlot = createElement(
    "div",
    "holdem-seat-action flex h-6 w-full flex-nowrap items-center justify-center gap-1 whitespace-nowrap max-sm:h-5.5",
  );
  if (isActive && isOpponent && view.result === null) {
    root.classList.add(
      "holdem-seat--thinking",
      "motion-safe:animate-[holdem-think-ring_1.5s_ease-in-out_infinite]",
    );
    const thinking = createElement(
      "span",
      "holdem-thinking inline-flex items-center gap-[3px] p-1 text-caution",
    );
    for (const delay of ["", "[animation-delay:160ms]", "[animation-delay:320ms]"]) {
      const dot = createElement(
        "span",
        `size-1 rounded-full bg-current motion-safe:animate-[holdem-think-dot_1.2s_ease-in-out_infinite] ${delay}`,
      );
      dot.setAttribute("aria-hidden", "true");
      thinking.append(dot);
    }
    thinking.append(createElement("span", "holdem-sr-only sr-only", labels.thinking));
    actionSlot.append(thinking);
  }

  if (latestAction?.actorId === seat.id) {
    root.classList.add("holdem-seat--acted");
    const calloutStyle =
      latestAction.action.type === "all-in"
        ? "holdem-callout--allin scale-106 border border-danger bg-danger font-extrabold text-canvas ring-1 ring-danger"
        : "bg-ink font-bold text-canvas";
    actionSlot.append(
      createElement(
        "span",
        `holdem-callout inline-block max-w-full truncate rounded-pill px-[0.55rem] py-[0.15rem] text-xs leading-tight motion-safe:animate-[holdem-callout-pop_var(--duration-normal)_var(--ease-out)_both] ${calloutStyle}`,
        formatDecisionText(latestAction, labels),
        "action-callout",
      ),
    );
  }

  const metaSlot = createElement(
    "div",
    "holdem-seat-meta flex h-4.5 w-full flex-nowrap items-center justify-center gap-1 whitespace-nowrap max-sm:h-4",
  );
  if (seat.streetBet > 0 && view.result === null) {
    metaSlot.append(
      createElement(
        "span",
        `holdem-commitment truncate text-xs/[1.4] ${isDimmed ? "text-ink" : "text-ink-muted"}`,
        `${labels.actions.bet} ${seat.streetBet}`,
      ),
    );
  }
  if (isWinner) {
    metaSlot.append(
      createElement(
        "strong",
        "holdem-winnings truncate text-xs/[1.4] text-positive motion-safe:animate-[holdem-status-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
        `${labels.winner} +${view.result?.payouts[seat.id]}`,
      ),
    );
  } else if (seat.isSittingOut || seat.hasFolded || seat.isAllIn) {
    const state = seat.isSittingOut
      ? seat.stack === 0
        ? labels.eliminated
        : labels.sittingOut
      : seat.hasFolded
        ? labels.folded
        : labels.actions["all-in"];
    const stateStyle = isDimmed ? "text-ink" : "font-semibold text-danger";
    metaSlot.append(
      createElement("span", `holdem-seat-state shrink-0 text-xs/[1.4] ${stateStyle}`, state),
    );
  }

  const info = createElement(
    "div",
    "holdem-seat-info flex w-full min-w-0 flex-col items-center justify-center gap-y-0.5",
  );
  info.append(heading, stack, actionSlot, metaSlot);
  if (!isOpponent) {
    info.classList.add("min-h-27");
    const hintSlot = createElement(
      "div",
      "holdem-seat-hint flex h-5 w-full flex-nowrap items-center justify-center whitespace-nowrap max-sm:h-4.5",
    );
    if (hint?.handBadge) {
      const badgeStyle =
        (hint.hintedCards?.size ?? 0) > 0
          ? "holdem-hand-badge--made border-caution/40 bg-caution-surface font-semibold text-caution"
          : "border-line bg-panel font-medium text-ink-muted";
      const badge = createElement(
        hint.handTermKey ? "button" : "span",
        `holdem-hand-badge inline-block max-w-full truncate rounded-pill border px-2 py-0.5 text-xs leading-none ${badgeStyle}`,
        hint.handBadge,
        "hand-badge",
      );
      if (hint.handTermKey) {
        badge.setAttribute("type", "button");
        badge.dataset.term = hint.handTermKey;
        badge.classList.add(
          "cursor-help",
          "underline",
          "decoration-dotted",
          "underline-offset-[2px]",
        );
      }
      hintSlot.append(badge);
    }
    info.append(hintSlot);
  }
  root.append(info, cards);
  return root;
}
