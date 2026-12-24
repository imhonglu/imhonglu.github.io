// cspell:words allin
import type { PublicSeatView, SeatTableView } from "../types/game.ts";
import { createCardElement } from "./create-card-element.ts";
import { createElement } from "./create-element.ts";
import type { TableTransition } from "./describe-table-transition.ts";
import { formatCardCode } from "./format-card-code.ts";
import { formatDecisionText } from "./format-decision-text.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";

const marker =
  "inline-grid size-5.5 flex-none place-items-center rounded-full text-[0.6875rem] font-extrabold [@media(max-width:640px)]:size-4.5 [@media(max-width:640px)]:text-[0.625rem]";
const blind = `holdem-blind ${marker} border border-line-strong bg-panel`;
const opponentSeat = [
  "flex max-w-48 min-w-0 flex-[1_1_6.5rem] flex-col justify-center gap-2 px-1.5 py-2.5",
  "[@media(max-width:640px)]:max-w-36 [@media(max-width:640px)]:basis-[28%] [@media(max-width:640px)]:gap-1.5",
  "[@media(max-width:640px)]:px-1 [@media(max-width:640px)]:py-2 [@media(max-width:640px)]:text-xs/[1.4]",
].join(" ");
const viewerSeat = [
  "grid min-h-32 grid-cols-[minmax(0,1fr)_auto] gap-2.5 p-3",
  "[@media(max-width:640px)]:min-h-0 [@media(max-width:640px)]:gap-3 [@media(max-width:640px)]:p-2.5",
].join(" ");
// Reserve the 5:7 card sizes from createCardElement even when the seat sits out.
const opponentCards =
  "h-[3.15rem] w-[4.875rem] [@media(max-width:640px)]:h-[calc(clamp(1.75rem,8vw,2.25rem)*7/5)] [@media(max-width:640px)]:w-[calc(clamp(1.75rem,8vw,2.25rem)*2+0.25rem)]";
const viewerCards = [
  "h-[calc(clamp(3.125rem,5vw,4.5rem)*7/5)] w-[calc(clamp(3.125rem,5vw,4.5rem)*2+0.375rem)]",
  "[@media(max-width:640px)]:h-[calc(3.625rem*7/5)] [@media(max-width:640px)]:w-[calc(3.625rem*2+0.25rem)]",
].join(" ");
const seatRow =
  "flex max-w-full flex-nowrap items-center justify-center gap-1.5 [@media(max-width:640px)]:gap-1";

/** Renders one seat without inferring cards that the projection withheld. */
export function renderSeat(
  seat: PublicSeatView,
  view: SeatTableView,
  labels: HoldemLabels,
  winningCards: ReadonlySet<string>,
  transition: TableTransition,
): HTMLElement {
  const { settlementDelayMs, latestAction } = transition;
  const isOpponent = seat.id !== view.viewerSeatId;
  const isWinner = view.result?.winners.includes(seat.id) ?? false;
  const seatLayout = isOpponent ? opponentSeat : viewerSeat;
  const isActive = seat.id === view.actingSeatId;
  const emphasis =
    isActive || isWinner ? "border-ink [box-shadow:0_0_0_1px_var(--ink)]" : "border-line";
  const root = createElement(
    "div",
    `holdem-seat items-center rounded-lg border bg-elevated ${seatLayout} ${emphasis}`,
  );
  root.classList.toggle("holdem-seat--active", isActive);
  root.classList.toggle("holdem-seat--folded", seat.hasFolded);
  if (isWinner) {
    root.classList.add(
      "holdem-seat--winner",
      "motion-safe:animate-[holdem-seat-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    );
    if (settlementDelayMs > 0) {
      root.style.setProperty("--settle-delay", `${settlementDelayMs}ms`);
    }
  }

  const heading = createElement(
    "div",
    `holdem-seat-heading ${seatRow} h-5.5 w-full [@media(max-width:640px)]:h-4.5`,
  );
  heading.append(createElement("strong", "holdem-name truncate", seat.name));
  if (view.seats[view.buttonIndex]?.id === seat.id) {
    heading.append(
      createElement("span", `holdem-dealer ${marker} bg-ink text-canvas`, labels.dealer),
    );
  }
  if (seat.id === view.smallBlindSeatId) {
    heading.append(createElement("span", blind, labels.smallBlind));
  }
  if (seat.id === view.bigBlindSeatId) {
    heading.append(createElement("span", blind, labels.bigBlind));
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
    `holdem-stack h-5 w-full justify-center whitespace-nowrap [@media(max-width:640px)]:h-4.5 ${holdemButtons.chipAmount}`,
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
    "holdem-seat-action flex h-6 w-full flex-nowrap items-center justify-center gap-1 whitespace-nowrap [@media(max-width:640px)]:h-5.5",
  );
  if (isActive && isOpponent && view.result === null) {
    root.classList.add(
      "holdem-seat--thinking",
      "motion-safe:animate-[holdem-think-ring_1.5s_ease-in-out_infinite]",
    );
    const thinking = createElement(
      "span",
      "holdem-thinking inline-flex items-center gap-[3px] p-1 text-ink-muted",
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
        ? "holdem-callout--allin scale-[1.06] border border-canvas font-extrabold ring-1 ring-ink"
        : "font-bold";
    actionSlot.append(
      createElement(
        "span",
        `holdem-callout inline-block max-w-full truncate rounded-pill bg-ink px-[0.55rem] py-[0.15rem] text-[0.72rem] leading-tight text-canvas motion-safe:animate-[holdem-callout-pop_var(--duration-normal)_var(--ease-out)_both] ${calloutStyle}`,
        formatDecisionText(latestAction, labels),
        "action-callout",
      ),
    );
  }

  const metaSlot = createElement(
    "div",
    "holdem-seat-meta flex h-4.5 w-full flex-nowrap items-center justify-center gap-1 whitespace-nowrap [@media(max-width:640px)]:h-4",
  );
  if (seat.streetBet > 0 && view.result === null) {
    metaSlot.append(
      createElement(
        "span",
        "holdem-commitment truncate text-xs/[1.4] text-ink-muted",
        `${labels.actions.bet} ${seat.streetBet}`,
      ),
    );
  }
  if (isWinner) {
    metaSlot.append(
      createElement(
        "strong",
        "holdem-winnings truncate text-xs/[1.4] motion-safe:animate-[holdem-status-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
        `${labels.winner} +${view.result?.payouts[seat.id]}`,
      ),
    );
  } else if (seat.isSittingOut || seat.hasFolded || seat.isAllIn) {
    const state = seat.isSittingOut
      ? labels.sittingOut
      : seat.hasFolded
        ? labels.folded
        : labels.actions["all-in"];
    metaSlot.append(
      createElement("span", "holdem-seat-state shrink-0 text-xs/[1.4] text-ink-muted", state),
    );
  }

  const info = createElement(
    "div",
    "holdem-seat-info flex w-full min-w-0 flex-col items-center justify-center gap-y-0.5",
  );
  // The four mobile rows total 80px, just below the viewer's 81.2px cards.
  info.classList.toggle("min-h-[5.375rem]", !isOpponent);
  info.append(heading, stack, actionSlot, metaSlot);
  root.append(info, cards);
  return root;
}
