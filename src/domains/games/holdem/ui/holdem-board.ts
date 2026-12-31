// cspell:words allin
import { HOLDEM_STREETS, type Street } from "../constants/holdem-streets.ts";
import type { HandResult, PublicSeatView, SeatTableView } from "../types/game.ts";
import type { HandHint } from "../types/hand-hint.ts";
import { classifyHandTier, type HandVisualTier } from "./classify-hand-tier.ts";
import { createCardElement } from "./create-card-element.ts";
import { createElement } from "./create-element.ts";
import { createTermButton } from "./create-term-button.ts";
import { describeHandResult } from "./describe-hand-result.ts";
import type { TableTransition } from "./describe-table-transition.ts";
import { formatCardCode } from "./format-card-code.ts";
import { formatHandSummary } from "./format-hand-summary.ts";
import { getHandTermKey } from "./get-hand-term-key.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { getSeatLastActions } from "./get-seat-last-actions.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";
import { HOLDEM_TERM_TARGET } from "./holdem-touch-targets.ts";
import { holdemTypography } from "./holdem-typography.ts";
import { isViewerTurn } from "./is-viewer-turn.ts";
import { renderSeat, type RenderSeatHintOptions } from "./render-seat.ts";

/** 좌석과 보드에 함께 적용할 카드 강조와 상태 안내입니다. */
export interface HoldemBoardRenderOptions {
  readonly hint?: HandHint | null;
  readonly statusMessage?: string | null;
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
  viewerOutcome: null,
  seatLastActions: new Map(),
};

const emptySet: ReadonlySet<string> = new Set();
const termUnderline =
  "underline decoration-dotted decoration-1 underline-offset-4 hover:decoration-current focus-visible:decoration-current";
const potTerm = `${HOLDEM_TERM_TARGET} cursor-help decoration-ink-muted/60 ${termUnderline}`;
const blindsTerm =
  "cursor-help underline decoration-ink-muted/60 decoration-dotted underline-offset-[2px]";
const streetStep = "cursor-help rounded-sm px-2 py-1";
const activeStreet = `holdem-street ${streetStep} ${HOLDEM_TERM_TARGET} bg-ink font-semibold text-canvas max-sm:px-2 max-sm:py-1 motion-safe:[&.holdem-street--changed]:animate-[holdem-street-pulse_var(--duration-slow)_var(--ease-out)]`;
// 모바일에서는 현재 단계만 터치할 수 있도록 나머지 도트의 포인터 입력을 막습니다.
const inactiveStreetDot =
  "max-sm:pointer-events-none max-sm:size-2 max-sm:min-w-0 max-sm:rounded-full max-sm:p-0 max-sm:text-[0px] max-sm:no-underline max-sm:before:hidden";
// 단계가 바뀌어도 옆 버튼이 밀리지 않도록 굵은 글자의 너비를 미리 확보합니다.
const inactiveStreet = `${streetStep} font-medium ${termUnderline} before:invisible before:block before:h-0 before:font-semibold before:content-[attr(aria-label)] ${inactiveStreetDot}`;

/** 같은 효과가 연달아 발생해도 매번 애니메이션을 처음부터 재생합니다. */
function animate(node: HTMLElement, name: string, isActive: boolean) {
  if (isActive && node.classList.contains(name)) {
    node.classList.remove(name);
    node.getBoundingClientRect();
  }

  node.classList.toggle(name, isActive);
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

/** 정산 결과를 복원할 때 쇼다운 연출을 반복하지 않고 패배한 카드의 탈색을 유지합니다. */
function suppressSettlementAnimation(container: HTMLElement) {
  for (const node of container.querySelectorAll<HTMLElement>(
    ".holdem-seat--winner, .holdem-card--winner, .holdem-card--loser, .holdem-winnings, .holdem-showdown-hand, .holdem-card--showdown-up, .holdem-card--showdown-down",
  )) {
    node.style.animationName = "none";

    if (node.classList.contains("holdem-card--loser")) {
      node.classList.add("opacity-55", "grayscale-[45%]");
    }
  }
}

/** 차례가 없는 관전 화면에서는 안내 문구를 비웁니다. */
function tableStatus(view: SeatTableView, labels: HoldemLabels) {
  if (view.result) {
    return describeHandResult(view, labels)?.status ?? "";
  }

  const { seats, actingSeatId } = view;
  const actor = seats.find(({ id }) => id === actingSeatId);

  if (actor === undefined) {
    return "";
  }

  return isViewerTurn(view) ? labels.yourTurn : `${labels.toAct} - ${actor.name}`;
}

/** 테이블의 핸드 정보와 좌석, 진행 단계, 팟, 공용 카드와 상태 안내를 관리합니다. */
export class HoldemBoard {
  /** 공용 카드와 좌석을 같은 일정으로 표시하는 테이블입니다. */
  readonly element = createElement(
    "div",
    [
      `holdem-table ${holdemSurfaces.frame} relative grid flex-1 grid-rows-[auto_auto_1fr_auto] items-center gap-2 overflow-hidden bg-panel`,
      "transition-[border-color,box-shadow] duration-(--duration-normal) ease-out motion-reduce:transition-none",
      "[&.holdem-table--your-turn]:border-caution [&.holdem-table--your-turn]:inset-ring-2 [&.holdem-table--your-turn]:inset-ring-caution/25",
      "md:before:pointer-events-none md:before:absolute md:before:inset-x-10 md:before:inset-y-11 md:before:rounded-full md:before:border md:before:border-line-strong/60 md:before:bg-canvas/40 md:before:content-['']",
      "md:before:transition-colors md:before:duration-(--duration-normal) md:motion-reduce:before:transition-none",
      "md:[&.holdem-table--your-turn]:before:border-caution/50",
      "px-[clamp(0.75rem,2vw,1.25rem)] py-2 text-center",
      "max-sm:gap-2 max-sm:px-2 max-sm:py-2",
      "motion-safe:[&.holdem-table--allin]:animate-[holdem-table-impact_var(--duration-slow)_var(--ease-out)]",
    ].join(" "),
  );
  readonly #meta = createElement(
    "div",
    "holdem-table-meta relative z-[1] flex items-center justify-center gap-1.5 text-xs leading-none font-medium text-ink-muted tabular-nums",
  );
  readonly #seats = createElement("span", "holdem-table-seats");
  readonly #hand = createElement("span", "holdem-hand");
  readonly #blinds = createTermButton(
    "table:blinds",
    `holdem-blinds ${blindsTerm} ${HOLDEM_TERM_TARGET}`,
  );
  readonly #opponents = createElement(
    "div",
    "holdem-opponents relative z-[1] flex w-full max-w-224 flex-wrap justify-center gap-3 justify-self-center pb-2 max-sm:gap-2 max-sm:pb-1",
  );
  readonly #player = createElement(
    "div",
    "holdem-player relative z-[1] w-full max-w-102 justify-self-center empty:hidden",
  );
  readonly #center = createElement(
    "div",
    "holdem-center relative z-[1] grid w-full grid-cols-1 justify-items-center gap-1 self-center",
  );
  readonly #streets = createElement(
    "div",
    "holdem-streets inline-flex flex-nowrap items-center gap-0.5 rounded-lg border border-line bg-panel p-[calc(0.25rem-1px)] text-xs leading-none whitespace-nowrap max-sm:gap-2",
  );
  readonly #streetSteps;
  readonly #pot = createTermButton(
    "table:pot",
    `holdem-pot ${holdemTypography.chipAmount} ${potTerm} text-2xl/tight font-bold tabular-nums text-ink before:text-caution max-sm:text-lg/tight motion-safe:[&.holdem-pot--pulse]:animate-[holdem-value-pulse_var(--duration-slow)_var(--ease-out)]`,
    "",
    "pot",
  );
  readonly #pots = createElement(
    "div",
    "holdem-pots flex h-6 w-full flex-nowrap items-center justify-center-safe gap-2 overflow-x-auto max-sm:h-auto max-sm:px-1 max-sm:empty:hidden max-sm:has-[button]:mt-1 max-sm:has-[button]:h-11",
  );
  readonly #board = createElement(
    "div",
    "holdem-board grid w-full max-w-92 grid-cols-5 gap-[clamp(0.375rem,1vw,0.75rem)] max-lg:my-1",
  );
  readonly #statusSlot = createElement(
    "div",
    "holdem-status-slot flex min-h-8.5 w-full items-center justify-center max-sm:min-h-0",
  );
  readonly #status = createElement(
    "div",
    "holdem-status min-h-8.5 w-full max-w-92 rounded-md border border-line bg-elevated px-3 py-1.5 text-sm leading-snug font-semibold text-balance [&.holdem-status--routine]:sr-only [&.holdem-status--routine]:min-h-0 [&.holdem-status--settled]:border-positive [&.holdem-status--settled]:bg-positive [&.holdem-status--settled]:text-canvas motion-safe:[&.holdem-status--settled]:animate-[holdem-status-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
  );

  #lastHandNumber: number | null = null;
  #lastHandTier: HandVisualTier | null = null;

  /** 블라인드, 진행 단계와 팟 버튼은 차례가 바뀌어도 같은 요소를 유지합니다. */
  constructor() {
    const separator = createElement("span", "", "·");
    separator.setAttribute("aria-hidden", "true");
    this.#blinds.dataset.focusKey = "table:blinds";
    this.#meta.append(this.#seats, separator, this.#hand, separator.cloneNode(true), this.#blinds);
    const summary = createElement(
      "div",
      "flex flex-wrap items-center justify-center gap-3 max-sm:gap-2",
    );
    this.#streets.setAttribute("role", "group");
    this.#streetSteps = HOLDEM_STREETS.map((street) => {
      const step = createTermButton(`street:${street}`, inactiveStreet);
      this.#streets.append(step);

      return { street, step };
    });
    summary.append(this.#streets, this.#pot);
    this.#status.setAttribute("role", "status");
    this.#statusSlot.append(this.#status);
    this.#center.append(summary, this.#pots, this.#board, this.#statusSlot);
    this.element.append(this.#meta, this.#opponents, this.#center, this.#player);
  }

  /** 스트리트 버튼의 포커스를 유지하면서 표시 문구와 접근성 이름을 바꿉니다. */
  setLocale(labels: HoldemLabels): void {
    this.#streets.setAttribute("aria-label", labels.streetProgress);

    for (const { street, step } of this.#streetSteps) {
      step.textContent = labels.streets[street];
      step.setAttribute("aria-label", labels.streets[street]);
    }
  }

  /** 좌석과 같은 일정으로 공용 카드를 공개하고 정산 시점에 승리 카드를 강조합니다.
   *
   * @param timing - 전환을 생략하고 최종 상태를 복원할 때는 `null`을 전달합니다.
   */
  render(
    view: SeatTableView,
    previous: SeatTableView | null,
    timing: TableTransition | null,
    labels: HoldemLabels,
    options: HoldemBoardRenderOptions = {},
  ): void {
    const { result, config } = view;
    const { hint = null } = options;
    const transition: TableTransition = timing ?? {
      ...neutralTransition,
      seatLastActions: getSeatLastActions(view),
    };
    const isTransitionEnabled = timing !== null;
    const isHintVisible = result === null && hint !== null;
    const hintedCards = isHintVisible ? new Set(hint.highlightCards.map(formatCardCode)) : emptySet;
    const handBadge = isHintVisible ? formatHandSummary(hint, labels) : null;
    const handTermKey = isHintVisible ? getHandTermKey(hint) : null;
    const { tier, pips } = isHintVisible ? classifyHandTier(hint) : { tier: null, pips: null };
    const isTierUpgraded =
      isTransitionEnabled &&
      transition.isSameHand &&
      previous !== null &&
      this.#lastHandNumber === view.handNumber &&
      this.#lastHandTier !== null &&
      tier !== null &&
      tier > this.#lastHandTier;
    const winningCards = winningCardCodes(result);

    this.#lastHandNumber = view.handNumber;
    this.#lastHandTier = tier;
    this.#seats.textContent = `${view.seats.length}P`;
    this.#hand.textContent = `${labels.hand} #${view.handNumber}`;
    this.#blinds.textContent = `${labels.blinds} ${config.smallBlind}/${config.bigBlind}`;
    this.#renderSeats(view, labels, winningCards, transition, {
      hintedCards,
      handBadge,
      handTermKey,
      handTier: tier,
      handPips: pips,
      isTierUpgraded,
    });
    this.#renderStreets(
      view.street,
      isTransitionEnabled && previous !== null && previous.street !== view.street,
    );
    this.#pot.textContent = `${labels.pot} ${result?.potAwarded ?? view.pot}`;
    animate(this.element, "holdem-table--allin", transition.latestAction?.action.type === "all-in");
    animate(this.#pot, "holdem-pot--pulse", transition.hasPotChanged);
    const breakdown = result?.potBreakdown ?? view.sidePots;
    this.#pots.replaceChildren();

    if (breakdown.length > 1) {
      for (const [index, { amount }] of breakdown.entries()) {
        const name = index === 0 ? labels.mainPot : `${labels.sidePot} ${index}`;
        const share = createTermButton(
          index === 0 ? "table:main-pot" : "table:side-pot",
          `holdem-pot-share ${potTerm} shrink-0 rounded-full bg-elevated px-2.5 py-0.5 text-xs/[1.4] whitespace-nowrap text-ink-muted focus-visible:outline-offset-[-2px]`,
          `${name} ${amount}`,
        );
        share.dataset.focusKey = `pot-share:${index}`;
        this.#pots.append(share);
      }
    }

    this.#renderCards(view, transition, winningCards, hintedCards, tier);

    const isRoutine = result === null && options.statusMessage == null;

    this.element.classList.toggle("holdem-table--your-turn", isViewerTurn(view));
    this.#status.classList.toggle("holdem-status--settled", result !== null);
    // 스크린 리더가 차례 변경을 읽도록 일반 안내는 화면에서만 숨깁니다.
    this.#status.classList.toggle("holdem-status--routine", isRoutine);
    // 화면을 복원할 때도 승리한 좌석과 카드에 애니메이션이 다시 적용될 수 있습니다.
    this.#status.style.animationName = isTransitionEnabled ? "" : "none";

    if (!isTransitionEnabled && result !== null) {
      suppressSettlementAnimation(this.element);
    }

    if (transition.settlementDelayMs > 0) {
      this.#status.style.setProperty("--settle-delay", `${transition.settlementDelayMs}ms`);
    } else {
      this.#status.style.removeProperty("--settle-delay");
    }

    this.setStatus(options.statusMessage ?? tableStatus(view, labels));
  }

  /** 플레이어의 패에만 힌트를 표시하고 나머지 좌석에는 공개된 정보만 표시합니다. */
  #renderSeats(
    view: SeatTableView,
    labels: HoldemLabels,
    winningCards: ReadonlySet<string>,
    transition: TableTransition,
    hint: RenderSeatHintOptions,
  ) {
    this.#opponents.replaceChildren();
    this.#player.replaceChildren();

    for (const seat of view.seats) {
      if (seat.id === view.viewerSeatId) {
        this.#player.append(renderSeat(seat, view, labels, winningCards, transition, hint));
      } else {
        this.#opponents.append(renderSeat(seat, view, labels, winningCards, transition));
      }
    }

    this.#positionOpponents();
  }

  /** 양 끝에서 같은 거리에 있는 상대 좌석을 같은 높이에 놓습니다. */
  #positionOpponents() {
    const opponents = Array.from(this.#opponents.children);
    const count = opponents.length;

    for (const [index, seat] of opponents.entries()) {
      const distance = Math.min(index, count - 1 - index);
      const isEnd = count > 1 && count <= 3 && distance === 0;
      const isOuter = count >= 4 && distance === 0;
      const isInner = count >= 4 && distance === 1;
      seat.classList.toggle("translate-y-1.5", isEnd);
      seat.classList.toggle("md:translate-y-4", isEnd);
      seat.classList.toggle("sm:translate-y-2", isOuter);
      seat.classList.toggle("md:translate-y-6", isOuter);
      seat.classList.toggle("sm:translate-y-1", isInner);
      seat.classList.toggle("md:translate-y-2", isInner);
    }
  }

  /** 새로 배분한 카드만 공개하고 승리한 카드는 정산 시점에 맞춰 강조합니다. */
  #renderCards(
    view: SeatTableView,
    transition: TableTransition,
    winningCards: ReadonlySet<string>,
    hintedCards: ReadonlySet<string>,
    tier: HandVisualTier | null,
  ) {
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
      const presentation =
        delayMs !== undefined ? "deal" : !isWinner && hintedCards.has(code) ? "hint" : undefined;
      const face = createCardElement(card, {
        isWinner,
        presentation,
        hintTier: presentation === "hint" && tier !== null ? tier : undefined,
      });

      if (delayMs !== undefined) {
        face.style.setProperty("--deal-delay", `${delayMs}ms`);
      }

      if (isWinner && transition.settlementDelayMs > 0) {
        face.style.setProperty("--settle-delay", `${transition.settlementDelayMs}ms`);
      }

      this.#board.append(face);
    }
  }

  /** 정산 중 좌석 이름이나 경고가 바뀌면 카드 연출을 유지한 채 문구만 교체합니다. */
  setStatus(statusMessage: string): void {
    if (this.#status.textContent !== statusMessage) {
      this.#status.textContent = statusMessage;
    }
  }

  /** 같은 정산의 보드와 다른 좌석의 연출을 유지하면서 변경된 좌석만 교체합니다. */
  refreshSettledSeats(previous: SeatTableView, view: SeatTableView, labels: HoldemLabels): boolean {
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

        const node = renderSeat(seat, view, labels, winningCards, neutralTransition);
        node.style.animationName = "none";
        suppressSettlementAnimation(node);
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

    if (hasChanges) {
      this.#positionOpponents();
    }

    return hasChanges;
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
            ? "text-ink decoration-ink-muted/60 max-sm:bg-ink"
            : "text-ink-muted decoration-ink-muted/50 max-sm:bg-line-strong";
        step.className = `${inactiveStreet} ${colors}`;
        delete step.dataset.testid;
        step.removeAttribute("aria-current");
      }
    }
  }
}
