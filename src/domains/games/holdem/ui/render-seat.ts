// cspell:words allin
import type { PublicSeatView, SeatTableView } from "../types/game.ts";
import type { HoldemTermKey } from "../types/holdem-term-key.ts";
import type { HandVisualTier } from "./classify-hand-tier.ts";
import { createCardElement } from "./create-card-element.ts";
import { createElement } from "./create-element.ts";
import { createTermButton } from "./create-term-button.ts";
import type { TableTransition } from "./describe-table-transition.ts";
import { formatCardCode } from "./format-card-code.ts";
import { formatDecisionText } from "./format-decision-text.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { holdemTypography } from "./holdem-typography.ts";

const badgeTarget =
  "relative max-sm:after:absolute max-sm:after:-inset-2.5 max-sm:after:min-h-[44px] max-sm:after:min-w-[44px] max-sm:after:content-['']";
// 두 명이 플레이할 때 딜러와 스몰 블라인드 마커의 터치 영역이 겹치지 않도록 양쪽으로 나눕니다.
const markerBase = `inline-grid flex-none cursor-help place-items-center rounded-full text-xs leading-none font-bold max-sm:not-last:after:-translate-x-3.5 max-sm:[.holdem-dealer+&]:after:translate-x-1.5 ${badgeTarget}`;
const blind = `holdem-blind ${markerBase} h-5.5 min-w-5.5 px-1.5 max-sm:h-5 max-sm:min-w-5 border border-line-strong bg-panel`;
const opponentSeat = [
  "flex max-w-48 min-w-0 flex-[1_1_6.5rem] flex-col justify-center gap-1 border p-2",
  "max-sm:max-w-36 max-sm:basis-[28%] max-sm:text-xs/[1.4]",
].join(" ");
const viewerSeat = "grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-2 p-4 max-sm:gap-2";
// 이번 핸드에 참여하지 않는 좌석에도 가로세로 비율이 5:7인 카드 두 장의 자리를 남겨 둡니다.
const opponentCards =
  "h-[3.15rem] w-19 max-sm:h-[calc(clamp(1.75rem,8vw,2.25rem)*7/5)] max-sm:w-[calc(clamp(1.75rem,8vw,2.25rem)*2+0.25rem)]";
const viewerCards = [
  "h-[calc(clamp(3.125rem,5vw,4.5rem)*7/5)] w-[calc(clamp(3.125rem,5vw,4.5rem)*2+0.25rem)]",
  "max-sm:h-[calc(3.625rem*7/5)] max-sm:w-30",
].join(" ");
const seatRow = "flex max-w-full flex-nowrap items-center justify-center";
const seatMotion = {
  up: {
    muck: "motion-safe:animate-[holdem-card-muck-up_320ms_var(--ease-out)_both]",
    toss: "motion-safe:animate-[holdem-chip-toss-up_var(--duration-slow)_var(--ease-out)_both]",
    shove: "motion-safe:animate-[holdem-chip-shove-up_340ms_var(--ease-out)_both]",
  },
  down: {
    muck: "motion-safe:animate-[holdem-card-muck-down_320ms_var(--ease-out)_both]",
    toss: "motion-safe:animate-[holdem-chip-toss-down_var(--duration-slow)_var(--ease-out)_both]",
    shove: "motion-safe:animate-[holdem-chip-shove-down_340ms_var(--ease-out)_both]",
  },
};
const badgeStyles = {
  0: "border-line bg-panel font-medium text-ink-muted",
  1: "border-ink bg-ink font-bold text-canvas",
  2: "border-caution bg-caution-surface font-bold text-caution",
  3: "border-positive bg-positive font-extrabold text-canvas",
} satisfies Record<HandVisualTier, string>;

/** 딜러와 블라인드 버튼에 약어를 표시하고 접근성 이름에는 전체 명칭을 씁니다. */
function createMarker(
  seat: PublicSeatView,
  classes: string,
  label: string,
  title: string,
  termKey: HoldemTermKey,
) {
  const badge = createTermButton(termKey, classes, label);
  badge.dataset.focusKey = `seat:${seat.id}:${termKey}`;
  badge.setAttribute("aria-label", title);

  return badge;
}

/** 내 좌석에서 강조할 카드와 패 요약 배지를 지정합니다. */
export interface RenderSeatHintOptions {
  readonly hintedCards?: ReadonlySet<string>;
  readonly handBadge?: string | null;
  /** 용어 키를 생략하거나 `null`로 지정하면 배지를 일반 텍스트로 표시합니다. */
  readonly handTermKey?: HoldemTermKey | null;
  /** 족보 배지에 적용할 4단계 시각 티어입니다. */
  readonly handTier?: HandVisualTier | null;
  /** 족보 강도 5칸 핍의 채움 개수입니다. */
  readonly handPips?: 1 | 2 | 3 | 4 | 5 | null;
  /** 같은 핸드에서 직전보다 높은 족보 티어로 승급됐는지 나타냅니다. */
  readonly isTierUpgraded?: boolean;
}

/** 족보 이름과 강도를 함께 표시하고 용어가 있는 배지는 설명 버튼으로 만듭니다. */
function createHandBadge(
  hint: RenderSeatHintOptions,
  name: string,
  tier: HandVisualTier,
  labels: HoldemLabels,
) {
  const classes = `holdem-hand-badge inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs leading-none ${badgeStyles[tier]}`;
  const badge = hint.handTermKey
    ? createTermButton(
        hint.handTermKey,
        `${classes} ${badgeTarget} cursor-help underline decoration-dotted underline-offset-[2px]`,
      )
    : createElement("span", classes);
  badge.dataset.testid = "holdem-hand-badge";
  badge.dataset.handTier = String(tier);
  badge.classList.toggle("holdem-hand-badge--made", tier >= 1);

  if (hint.handTermKey) {
    badge.dataset.focusKey = "viewer:hand-badge";
  }
  if (hint.isTierUpgraded) {
    badge.classList.add(
      "holdem-hand-badge--upgraded",
      "motion-safe:animate-[holdem-tier-pop_var(--duration-slow)_var(--ease-out)]",
    );
  }

  const pips = hint.handPips ?? (tier >= 1 ? 2 : 1);
  const meter = createElement("span", "holdem-hand-pips inline-flex shrink-0 items-center gap-0.5");
  meter.setAttribute("role", "img");
  meter.setAttribute("aria-label", `${labels.handStrength} ${pips}/5`);

  for (let index = 0; index < 5; index++) {
    const dot = createElement("span", "size-1.5 rounded-full bg-current");
    dot.classList.toggle("opacity-25", index >= pips);
    meter.append(dot);
  }

  // 버튼 전체에 말줄임을 적용하면 바깥으로 확장한 터치 영역도 잘립니다.
  badge.append(createElement("span", "block truncate", name), meter);
  return badge;
}

/** 내게 공개된 정보로 좌석 하나를 그리며, 보이지 않는 카드는 뒷면만 표시합니다. */
export function renderSeat(
  seat: PublicSeatView,
  view: SeatTableView,
  labels: HoldemLabels,
  winningCards: ReadonlySet<string>,
  transition: TableTransition,
  hint?: RenderSeatHintOptions,
): HTMLElement {
  const { settlementDelayMs, latestAction } = transition;
  const latestSeatAction = latestAction?.actorId === seat.id ? latestAction.action.type : null;
  const isOpponent = seat.id !== view.viewerSeatId;
  const direction = isOpponent ? "down" : "up";
  const isWinner = view.result?.winners.includes(seat.id) ?? false;
  const showdownEntry =
    view.result?.reason === "showdown"
      ? view.result.showdowns.find(({ seatId }) => seatId === seat.id)
      : undefined;
  const isLosingShowdown = showdownEntry !== undefined && !isWinner;
  const isDimmed = !isWinner && (seat.hasFolded || seat.isSittingOut);
  const seatLayout = isOpponent ? opponentSeat : viewerSeat;
  const isActive = seat.id === view.actingSeatId;
  const activeStyle = isOpponent
    ? "border-caution ring-1 ring-caution"
    : "border-caution ring-2 ring-caution/25";
  const emphasis = isWinner
    ? "border-positive ring-1 ring-positive"
    : isActive
      ? activeStyle
      : isOpponent
        ? "border-line"
        : "border-line-strong";
  const root = createElement(
    "div",
    `holdem-seat items-center rounded-2xl bg-elevated ${seatLayout} ${emphasis}`,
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

  const heading = createElement(
    "div",
    `holdem-seat-heading ${seatRow} h-5.5 w-full gap-1 max-sm:h-5`,
  );

  if (!isOpponent) {
    heading.append(
      createElement(
        "span",
        "holdem-you-tag shrink-0 rounded bg-ink px-1.5 py-0.5 text-xs leading-none font-bold text-canvas",
        labels.youTag,
      ),
    );
  }
  heading.append(createElement("strong", "holdem-name truncate", seat.name));

  if (view.seats[view.buttonIndex]?.id === seat.id) {
    heading.append(
      createMarker(
        seat,
        `holdem-dealer ${markerBase} size-5.5 max-sm:size-5 border border-caution bg-caution-surface ${isDimmed ? "text-ink" : "text-caution"}`,
        labels.dealer,
        labels.dealerTitle,
        "table:dealer",
      ),
    );
  }

  if (seat.id === view.smallBlindSeatId) {
    heading.append(
      createMarker(seat, blind, labels.smallBlind, labels.smallBlindTitle, "table:small-blind"),
    );
  }

  if (seat.id === view.bigBlindSeatId) {
    heading.append(
      createMarker(seat, blind, labels.bigBlind, labels.bigBlindTitle, "table:big-blind"),
    );
  }

  const tier = hint?.handTier ?? ((hint?.hintedCards?.size ?? 0) > 0 ? 1 : 0);
  const hintedCards = isOpponent || showdownEntry ? undefined : hint?.hintedCards;
  const showdownPush = showdownEntry ? direction : undefined;
  const cards = createElement(
    "div",
    `holdem-hole ${seatRow} ${isOpponent ? opponentCards : viewerCards}`,
  );
  cards.classList.add(showdownEntry ? "gap-1" : isOpponent ? "-space-x-2" : "-space-x-1.5");
  cards.classList.toggle("opacity-40", seat.hasFolded && seat.holeCards === null);

  if (latestSeatAction === "fold") {
    cards.classList.add("holdem-hole--muck", seatMotion[direction].muck);
  } else if (latestSeatAction === "check") {
    root.classList.add("holdem-seat--checked");
    cards.classList.add(
      "holdem-hole--checked",
      "motion-safe:animate-[holdem-check-tap_280ms_var(--ease-out)]",
    );
  }

  const revealed = transition.revealedHoleCards.find(({ seatId }) => seatId === seat.id);

  for (let index = 0; index < seat.holeCardCount; index++) {
    const card = seat.holeCards?.[index] ?? null;
    const delayMs = transition.isNewHand && !showdownEntry ? index * 80 : undefined;
    const revealDelayMs = isOpponent ? revealed?.cardDelaysMs[index] : undefined;
    const isRevealed = card !== null && revealDelayMs !== undefined;
    const code = card === null ? null : formatCardCode(card);
    const isWinningCard = code !== null && winningCards.has(code);
    const presentation = isRevealed
      ? "reveal"
      : delayMs !== undefined
        ? "deal"
        : !isWinningCard && code !== null && hintedCards?.has(code)
          ? "hint"
          : undefined;
    const face = createCardElement(card, {
      isCompact: isOpponent,
      isWinner: isWinningCard,
      presentation,
      hintTier: tier,
      fanAngle: index === 0 ? "left" : "right",
      showdownPush,
      isLosingShowdown,
    });

    if (isRevealed) {
      face.style.setProperty("--reveal-delay", `${revealDelayMs}ms`);

      if (transition.revealDurationMs > 0) {
        face.style.setProperty("--reveal-duration", `${transition.revealDurationMs}ms`);
      }
    } else if (delayMs !== undefined) {
      face.style.setProperty("--deal-delay", `${delayMs}ms`);
    }

    if ((isWinningCard || isLosingShowdown) && settlementDelayMs > 0) {
      face.style.setProperty("--settle-delay", `${settlementDelayMs}ms`);
    }

    cards.append(face);
  }

  const stack = createElement(
    "strong",
    `holdem-stack h-5 w-full justify-center whitespace-nowrap max-sm:h-4.5 ${holdemTypography.chipAmount}`,
    String(seat.stack),
  );
  stack.setAttribute("aria-label", `${labels.stack} ${seat.stack}`);

  if (transition.changedStackSeatIds.includes(seat.id)) {
    stack.classList.add(
      "holdem-stack--changed",
      "motion-safe:animate-[holdem-value-pulse_var(--duration-slow)_var(--ease-out)]",
    );
  }

  const actionSlot = createElement(
    "div",
    "holdem-seat-action flex h-6 w-full flex-nowrap items-center justify-center gap-1 whitespace-nowrap max-sm:h-5.5",
  );

  const isThinking = isActive && isOpponent && view.result === null;
  if (isThinking) {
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

  const lastAction = transition.seatLastActions.get(seat.id);
  if (latestAction?.actorId === seat.id) {
    root.classList.add("holdem-seat--acted");
    const calloutStyle =
      latestSeatAction === "all-in"
        ? "holdem-callout--allin scale-106 border border-danger bg-danger font-extrabold text-canvas ring-1 ring-danger"
        : "bg-ink font-bold text-canvas";
    actionSlot.append(
      createElement(
        "span",
        `holdem-callout inline-block max-w-full truncate rounded-full px-[0.55rem] py-[0.15rem] text-xs leading-tight motion-safe:animate-[holdem-callout-pop_var(--duration-normal)_var(--ease-out)_both] ${calloutStyle}`,
        formatDecisionText(latestAction, labels),
        "action-callout",
      ),
    );
  } else if (!isThinking && lastAction && !(seat.hasFolded && lastAction.action.type === "fold")) {
    actionSlot.append(
      createElement(
        "span",
        "holdem-callout holdem-callout--persisted max-w-full truncate rounded-full border border-line-strong bg-panel px-2 py-0.5 text-xs leading-tight font-semibold text-ink-muted",
        formatDecisionText(lastAction, labels),
      ),
    );
  }

  const metaSlot = createElement(
    "div",
    "holdem-seat-meta flex min-h-5 w-full flex-nowrap items-center justify-center gap-1 whitespace-nowrap",
  );

  if (seat.streetBet > 0 && view.result === null) {
    const style =
      latestSeatAction === "all-in"
        ? `holdem-commitment--shove border-danger bg-danger-surface font-bold text-danger ${seatMotion[direction].shove}`
        : `border-line bg-panel font-semibold before:text-caution ${isDimmed ? "text-ink" : "text-ink-muted"}`;
    const commitment = createElement(
      "span",
      `holdem-commitment ${holdemTypography.chipAmount} truncate rounded-full border px-2 py-0.5 text-xs/[1.4] ${style}`,
      `${labels.actions.bet} ${seat.streetBet}`,
    );

    if (latestSeatAction === "call" || latestSeatAction === "bet" || latestSeatAction === "raise") {
      commitment.classList.add("holdem-commitment--toss", seatMotion[direction].toss);
    }

    metaSlot.append(commitment);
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
    "holdem-seat-info flex w-full min-w-0 flex-col items-center justify-center gap-1",
  );
  info.append(heading, stack, actionSlot, metaSlot);
  root.append(info);

  let badgeSlot = root;
  if (!isOpponent) {
    info.classList.add("min-h-27");
    const column = createElement("div", "holdem-hero-cards flex flex-col items-center gap-1.5");
    const tray = createElement(
      "div",
      "holdem-hole-tray rounded-xl border border-line bg-panel px-2.5 py-2",
    );
    tray.append(cards);
    badgeSlot = createElement(
      "div",
      "holdem-seat-hint flex h-5 w-full flex-nowrap items-center justify-center whitespace-nowrap max-sm:h-4.5",
    );
    column.append(tray, badgeSlot);
    root.append(column);
  } else {
    root.append(cards);
  }

  if (showdownEntry) {
    const style = isWinner
      ? "border-positive bg-positive font-bold text-canvas"
      : "border-line bg-panel font-medium text-ink-muted";
    const badge = createElement(
      "span",
      `holdem-showdown-hand max-w-full truncate rounded-full border px-2 py-0.5 text-xs leading-tight motion-safe:animate-[holdem-status-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both] ${style}`,
      labels.categories[showdownEntry.hand.category],
    );
    if (settlementDelayMs > 0) {
      badge.style.setProperty("--settle-delay", `${settlementDelayMs}ms`);
    }
    badgeSlot.append(badge);
  } else if (!isOpponent && hint?.handBadge) {
    badgeSlot.append(createHandBadge(hint, hint.handBadge, tier, labels));
  }

  return root;
}
