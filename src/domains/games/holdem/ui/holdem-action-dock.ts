import type { LegalActions, PlayerAction, PublicSeatView, SeatTableView } from "../types/game.ts";
import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";
import type {
  HoldemToolbar,
  HoldemToolbarCallbacks,
  HoldemToolbarPermissions,
} from "./holdem-toolbar.ts";
import { isViewerTurn } from "./is-viewer-turn.ts";
import { renderActions } from "./render-actions.ts";

/** 베팅과 정산 이후의 선택을 매치 컨트롤러에 전달합니다. */
export interface HoldemActionDockCallbacks extends Pick<HoldemToolbarCallbacks, "onNewMatch"> {
  /** 현재 차례인 플레이어의 액션을 제출합니다. */
  readonly onAction: (action: PlayerAction) => void;
  /** 정산이 끝난 뒤 다음 핸드를 요청합니다. */
  readonly onNextHand: () => void;
  /** 탈락하거나 매치가 끝난 뒤 재경기를 요청합니다. 생략하면 `onNewMatch`를 호출합니다. */
  readonly onRematch?: () => void;
  /** 매치가 끝난 뒤 멀티플레이 방장이 대기실로 돌아갑니다. */
  readonly onReturnToLobby?: () => void;
}

/** 액션 도크에 표시할 버튼의 권한과 대기 안내입니다. */
export interface HoldemActionDockRenderOptions extends HoldemToolbarPermissions {
  /** @defaultValue `true` */
  readonly canAdvanceHand?: boolean;
  /** @defaultValue `canStartNewMatch`의 값 */
  readonly canRematch?: boolean;
  /** @defaultValue `false` */
  readonly canReturnToLobby?: boolean;
  /** 차례를 기다리는 동안 하단에 표시할 안내 문구입니다. */
  readonly waitingMessage?: string | null;
}

/** 차례별 단축키와 클릭 효과음을 테이블에 연결합니다. */
export interface HoldemActionDockOptions {
  readonly toolbar: Pick<HoldemToolbar, "bindTurnShortcuts" | "bindNextShortcuts">;
  readonly callbacks: HoldemActionDockCallbacks;
  readonly playClick: () => void;
}

/** 보드와 공개 시점을 맞추고 같은 정산의 요약을 유지하는 데 필요한 정보입니다. */
interface Settlement {
  readonly summary: string;
  readonly delayMs: number;
  readonly isSameSettlement: boolean;
  readonly hasSeatChanges: boolean;
}

/** 현재 차례에 표시할 액션과 기존 입력을 유지할 수 있는지 판단할 정보입니다. */
export interface HoldemActionDockRenderInput {
  readonly view: SeatTableView;
  readonly viewerSeat: PublicSeatView | undefined;
  readonly legalActions: LegalActions;
  readonly labels: HoldemLabels;
  readonly options: HoldemActionDockRenderOptions;
  readonly settlement: Settlement | null;
  /** 같은 핸드, 좌석, 로그 길이, 팟을 유지한 경우에만 이전 화면을 전달합니다. */
  readonly previousAtSamePosition: {
    readonly view: SeatTableView;
    readonly legalActions: LegalActions;
    readonly locale: HoldemLabels["locale"];
    readonly options: HoldemActionDockRenderOptions;
  } | null;
}

/** 언어를 바꾼 뒤 복원할 베팅 금액과 도크 안의 포커스 대상입니다. */
interface LocaleSnapshot {
  readonly amount: string | undefined;
  readonly focusKey: string | undefined;
}

const primary = `${holdemButtons.primary} flex-1`;
const secondary = `${holdemButtons.secondary} flex-1`;
const dockStatus = "holdem-dock-status text-center text-sm leading-snug text-ink-muted";

function waitingStatus(message: string) {
  return createElement("p", dockStatus, message, "dock-status");
}

/** 같은 차례라도 베팅 범위나 선택할 수 있는 액션이 바뀌면 기존 버튼을 폐기합니다. */
function hasSameActions(previous: LegalActions, current: LegalActions) {
  return (
    previous.canFold === current.canFold &&
    previous.canCheck === current.canCheck &&
    previous.callAmount === current.callAmount &&
    previous.canBet === current.canBet &&
    previous.canRaise === current.canRaise &&
    previous.minBetTo === current.minBetTo &&
    previous.maxBetTo === current.maxBetTo &&
    previous.canAllIn === current.canAllIn
  );
}

/** 경고만 갱신되면 입력을 유지하고 권한이나 베팅 범위가 바뀌면 새 컨트롤을 만듭니다. */
function canPreserveControls(input: HoldemActionDockRenderInput) {
  const {
    previousAtSamePosition: previous,
    view,
    viewerSeat,
    legalActions,
    labels,
    options,
    settlement,
  } = input;
  if (!previous || previous.locale !== labels.locale) {
    return false;
  }

  const canPreserveBet =
    isViewerTurn(view) &&
    isViewerTurn(previous.view) &&
    viewerSeat !== undefined &&
    previous.view.street === view.street &&
    previous.view.currentBet === view.currentBet &&
    previous.view.seats.find(({ id }) => id === viewerSeat.id)?.streetBet ===
      viewerSeat.streetBet &&
    hasSameActions(previous.legalActions, legalActions);

  return (
    (canPreserveBet ||
      (settlement !== null && settlement.isSameSettlement && !settlement.hasSeatChanges)) &&
    previous.view.matchWinnerId === view.matchWinnerId &&
    previous.options.canAdvanceHand === options.canAdvanceHand &&
    previous.options.canRematch === options.canRematch &&
    previous.options.canReturnToLobby === options.canReturnToLobby &&
    previous.options.waitingMessage === options.waitingMessage &&
    previous.options.isSoloControlsVisible === options.isSoloControlsVisible &&
    previous.options.canStartNewMatch === options.canStartNewMatch
  );
}

/** 현재 차례의 입력과 단축키, 대기 안내, 핸드 및 매치 정산을 관리합니다. */
export class HoldemActionDock {
  /** 테이블 아래에 배치할 액션 도크입니다. */
  readonly element: HTMLElement = createElement(
    "div",
    [
      `holdem-action-dock ${holdemSurfaces.elevated} ${holdemSurfaces.hideInLobby} shrink-0 px-4 py-2`,
      "max-sm:sticky max-sm:bottom-0 max-sm:z-[5] max-sm:p-2.5 max-sm:shadow-modal",
      "[&.holdem-action-dock--active]:border-caution [&.holdem-action-dock--active]:ring-2 [&.holdem-action-dock--active]:ring-caution/20",
      "[&.holdem-action-dock--waiting]:border-line [&.holdem-action-dock--waiting]:bg-panel/80",
      "group-has-[.holdem-player:empty]/app:has-[.holdem-controls:empty]:hidden",
    ].join(" "),
  );
  readonly #controls = createElement(
    "div",
    "holdem-controls grid min-h-[140px] grid-cols-1 content-center max-sm:min-h-[132px]",
  );
  readonly #toolbar: HoldemActionDockOptions["toolbar"];
  readonly #callbacks: HoldemActionDockCallbacks;
  readonly #playClick: () => void;
  #turn = new AbortController();

  /** 테이블과 단축키 및 효과음을 공유하는 도크를 만듭니다. */
  constructor({ toolbar, callbacks, playClick }: HoldemActionDockOptions) {
    this.#toolbar = toolbar;
    this.#callbacks = callbacks;
    this.#playClick = playClick;
    this.element.append(this.#controls);
  }

  /** 내 차례와 상대를 기다리는 동안을 액션 도크의 테두리와 배경으로 구분합니다. */
  syncState(view: SeatTableView): void {
    const isActive = isViewerTurn(view);
    const isWaiting = view.result === null && view.viewerSeatId !== null && !isActive;
    this.element.classList.toggle("holdem-action-dock--active", isActive);
    this.element.classList.toggle("holdem-action-dock--waiting", isWaiting);
  }

  /** 같은 차례의 입력과 정산 연출을 유지하면서 허용된 동작만 연결합니다. */
  render(input: HoldemActionDockRenderInput): void {
    if (canPreserveControls(input)) {
      return;
    }

    this.#turn.abort();
    this.#turn = new AbortController();

    if (input.view.viewerSeatId === null) {
      this.#controls.replaceChildren();
    } else if (input.settlement) {
      this.#renderSettlement(input, input.settlement);
    } else {
      this.#renderControls(input);
    }
  }

  get #slider() {
    return this.#controls.querySelector<HTMLInputElement>('[data-focus-key="slider"]');
  }

  get #focusKey() {
    return this.#controls.querySelector<HTMLElement>(":focus[data-focus-key]")?.dataset.focusKey;
  }

  /** 도크 안에 같은 동작이 남아 있을 때만 스크롤 위치를 유지하며 포커스를 돌려줍니다. */
  #restoreFocus(focusKey: string | undefined) {
    if (focusKey) {
      this.#controls
        .querySelector<HTMLElement>(`[data-focus-key="${focusKey}"]`)
        ?.focus({ preventScroll: true });
    }
  }

  /** 버튼 순서가 달라져도 같은 동작을 찾을 수 있도록 포커스와 베팅 금액을 기록합니다. */
  captureLocaleSnapshot(): LocaleSnapshot {
    return { amount: this.#slider?.value, focusKey: this.#focusKey };
  }

  /** 번역된 금액 안내를 갱신하고 이전에 선택한 컨트롤이 남아 있을 때만 포커스를 돌려줍니다. */
  restoreLocaleSnapshot({ amount, focusKey }: LocaleSnapshot): void {
    const slider = this.#slider;
    if (slider && amount !== undefined) {
      slider.value = amount;
      slider.dispatchEvent(new Event("input"));
    }

    this.#restoreFocus(focusKey);
  }

  /** 현재 차례의 버튼과 슬라이더, 단축키를 해제합니다. */
  dispose(): void {
    this.#turn.abort();
  }

  /** 현재 차례에 허용된 액션과 단축키만 활성화합니다. */
  #renderControls({
    view,
    viewerSeat,
    legalActions,
    options,
    labels,
  }: HoldemActionDockRenderInput) {
    const { seats, actingSeatId } = view;

    if (isViewerTurn(view)) {
      const { element, shortcuts } = renderActions(
        view,
        legalActions,
        labels,
        (action) => this.#callbacks.onAction(action),
        this.#playClick,
        this.#turn.signal,
      );
      this.#controls.replaceChildren(element);
      this.#toolbar.bindTurnShortcuts(shortcuts, this.#turn.signal);

      return;
    }

    const { isSoloControlsVisible = true, canStartNewMatch = true, waitingMessage } = options;
    const actor = seats.find(({ id }) => id === actingSeatId);
    const status = createElement(
      "div",
      `${dockStatus} flex flex-wrap items-center justify-center gap-2`,
      "",
      "dock-status",
    );

    if (viewerSeat?.stack === 0 && viewerSeat.isSittingOut) {
      status.textContent = `${labels.eliminatedNotice} (${labels.spectating}${actor ? ` - ${actor.name}` : ""})`;

      if (isSoloControlsVisible && canStartNewMatch) {
        status.append(this.#rematchButton(labels.playAgain, holdemButtons.primary));
      }
    } else if (viewerSeat?.hasFolded) {
      status.textContent = `${labels.foldedSpectating}${actor ? ` (${labels.waitingForActor}: ${actor.name})` : ""}`;
    } else {
      status.textContent = actor
        ? `${labels.waitingForActor}: ${actor.name}`
        : (waitingMessage ?? "");
    }

    this.#controls.replaceChildren(status);
  }

  /** 정산 요약의 공개 시점을 지키면서 변경된 버튼과 대기 문구를 반영합니다. */
  #renderSettlement(
    { view, viewerSeat, options, labels }: HoldemActionDockRenderInput,
    { summary: handSummary, isSameSettlement, delayMs: settlementDelayMs }: Settlement,
  ) {
    const { matchWinnerId, seats } = view;
    const isMatchOver = matchWinnerId !== null;
    const isSolo = options.isSoloControlsVisible ?? true;
    const isEliminated = isSolo && viewerSeat?.stack === 0;
    const testId = isMatchOver ? "match-summary" : "hand-summary";
    const current = isSameSettlement
      ? this.#controls.querySelector<HTMLElement>(`.holdem-${testId}`)
      : null;
    const hasViewerWon = matchWinnerId === view.viewerSeatId;
    const classes = isMatchOver
      ? `holdem-match-summary text-center text-sm leading-snug font-semibold ${hasViewerWon ? "text-positive" : "text-ink"}`
      : "holdem-hand-summary truncate text-center text-xs/[1.4] text-ink-muted";
    const summary = current ?? createElement("p", classes, "", testId);
    let message = isEliminated ? `${labels.eliminatedNotice} ${handSummary}` : handSummary;
    if (isMatchOver) {
      const winnerName = seats.find(({ id }) => id === matchWinnerId)?.name ?? matchWinnerId;
      const title = hasViewerWon ? labels.matchVictory : `${winnerName}${labels.wonMatchSuffix}`;
      message = `${title} (${view.handNumber}${labels.handsPlayedSuffix})`;
    }
    if (summary.textContent !== message) {
      summary.textContent = message;
      if (!isMatchOver || current) {
        summary.title = isMatchOver ? "" : message;
      }
    }

    const actions = isMatchOver
      ? this.#matchActions(labels, options, isSolo)
      : this.#handActions(labels, options, isEliminated);
    if (current) {
      const focusKey = this.#focusKey;
      current.nextElementSibling?.replaceWith(actions);
      this.#restoreFocus(focusKey);
      return;
    }
    if (settlementDelayMs > 0) {
      summary.classList.add(
        "motion-safe:animate-[holdem-status-settle_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
      );
      summary.style.setProperty("--settle-delay", `${settlementDelayMs}ms`);
    }
    const name = isMatchOver ? "holdem-match-over" : "holdem-settled-dock";
    const dock = createElement("div", `${name} grid grid-cols-1 gap-2`);
    dock.append(summary, actions);
    this.#controls.replaceChildren(dock);
  }

  /** 매치가 끝난 뒤 재경기와 대기실 복귀 권한에 맞는 버튼을 표시합니다. */
  #matchActions(labels: HoldemLabels, options: HoldemActionDockRenderOptions, isSolo: boolean) {
    const { canRematch = options.canStartNewMatch ?? true, canReturnToLobby } = options;
    const { onReturnToLobby } = this.#callbacks;
    const { playAgain, rematch, p2p } = labels;
    const row = createElement("div", "flex flex-wrap items-center justify-center gap-2");

    if (canRematch) {
      const button = this.#rematchButton(isSolo ? playAgain : rematch, primary);
      row.append(button);
      this.#toolbar.bindNextShortcuts(button, this.#turn.signal);
    }

    if (canReturnToLobby && onReturnToLobby) {
      row.append(this.#dockButton("match-lobby", p2p.returnToLobby, secondary, onReturnToLobby));
    }

    if (!canRematch && !canReturnToLobby) {
      row.append(waitingStatus(options.waitingMessage ?? p2p.waitingForRematch));
    }

    return row;
  }

  /** 탈락 직후 재경기 버튼이 있어도 단축키는 다음 핸드에 연결합니다. */
  #handActions(
    labels: HoldemLabels,
    options: HoldemActionDockRenderOptions,
    isEliminated: boolean,
  ) {
    const { nextHand, playAgain, p2p } = labels;

    if (options.canAdvanceHand === false) {
      return waitingStatus(options.waitingMessage ?? p2p.waitingForNextHand);
    }

    const canReplay = isEliminated && options.canStartNewMatch !== false;
    const classes = canReplay ? secondary : `${holdemButtons.primary} w-full`;
    const next = this.#dockButton("next-hand", nextHand, classes, () =>
      this.#callbacks.onNextHand(),
    );
    this.#toolbar.bindNextShortcuts(next, this.#turn.signal);

    if (!canReplay) {
      return next;
    }

    const row = createElement("div", "flex flex-wrap items-center gap-2");
    row.append(this.#rematchButton(playAgain, primary), next);

    return row;
  }

  /** 재경기 버튼을 누르면 `onRematch`를 호출하고, 생략된 경우 `onNewMatch`를 호출합니다. */
  #rematchButton(label: string, classes: string) {
    return this.#dockButton("rematch", label, classes, () =>
      (this.#callbacks.onRematch ?? this.#callbacks.onNewMatch)(),
    );
  }

  /** 도크 버튼의 효과음과 입력을 현재 차례에만 연결합니다. */
  #dockButton(testId: string, label: string, classes: string, onClick: () => void) {
    const button = createHoldemButton({
      testId,
      label,
      className: `holdem-${testId} ${classes}`,
      signal: this.#turn.signal,
      onClick: () => {
        this.#playClick();
        onClick();
      },
    });
    button.dataset.focusKey = testId;
    return button;
  }
}
