import type { SeatTableView } from "../types/game.ts";
import type { HandHint } from "../types/hand-hint.ts";
import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import { formatHandSummary } from "./format-hand-summary.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";
import { holdemTypography } from "./holdem-typography.ts";
import { renderActionHistory } from "./render-action-history.ts";
import { renderDeckTracker } from "./render-deck-tracker.ts";
import { selectTrackerSummary } from "./select-tracker-summary.ts";

/** 사이드 레일의 초기 언어와 트래커 표시 여부, 이벤트 리스너의 수명을 지정합니다. */
export interface HoldemRailOptions {
  readonly labels: HoldemLabels;
  /** 생략하면 트래커를 표시합니다. */
  readonly isTrackerVisible?: boolean;
  readonly signal: AbortSignal;
}

/** 모바일 화면에서 한 번에 하나만 펼칠 수 있는 보조 패널입니다. */
type MobilePanel = "tracker" | "log";

let nextMobileRailId = 0;

/** 덱 트래커와 진행 기록을 표시하고 모바일에서는 한 번에 한 패널만 펼칩니다. */
export class HoldemRail {
  /** 메인 테이블 옆에 배치할 사이드 레일입니다. */
  readonly element: HTMLElement = createElement(
    "aside",
    `holdem-rail ${holdemSurfaces.hideInLobby} flex min-h-0 flex-col gap-2.5 max-sm:gap-2 lg:h-0 lg:min-h-full`,
  );
  #labels: HoldemLabels;
  #hint: HandHint | null = null;
  #isTrackerVisible: boolean;
  #logCountValue = 0;
  #mobileActivePanel: MobilePanel | null = null;
  readonly #mobileRailBar = createElement(
    "div",
    "holdem-mobile-rail-bar hidden max-lg:grid max-lg:grid-cols-2 max-lg:gap-2 has-[button[hidden]]:max-lg:grid-cols-1",
    "",
    "mobile-rail-bar",
  );
  readonly #mobileTrackerToggle: HTMLButtonElement;
  readonly #mobileLogToggle: HTMLButtonElement;
  readonly #tracker = createElement(
    "div",
    "holdem-tracker-slot empty:hidden max-lg:data-[mobile-open=false]:hidden",
    "",
    "tracker-slot",
  );
  readonly #log = createElement(
    "div",
    `holdem-log ${holdemSurfaces.railPanel} max-lg:data-[mobile-open=false]:hidden lg:flex lg:min-h-0 lg:flex-1 lg:flex-col`,
  );
  readonly #logTitle = createElement(
    "strong",
    `holdem-log-title block ${holdemTypography.panelTitle}`,
  );
  readonly #logCount = createElement(
    "span",
    "holdem-log-count text-xs font-medium text-ink-muted tabular-nums",
  );
  readonly #history = createElement(
    "ol",
    "holdem-history mt-1.5 grid min-h-25 max-h-56 content-start divide-y divide-line/60 overflow-y-auto pr-0.5 text-xs/[1.4] lg:min-h-0 lg:flex-1 lg:max-h-none",
  );

  /**
   * 두 모바일 패널을 접은 상태로 레일을 만듭니다.
   *
   * @remarks
   * 호출자는 레일을 폐기할 때 `signal`을 제공한 컨트롤러의 `abort()`를 호출해
   * 모바일 버튼의 클릭 리스너와 레일의 키보드 리스너를 해제합니다.
   */
  constructor({ labels, isTrackerVisible = true, signal }: HoldemRailOptions) {
    this.#labels = labels;
    this.#isTrackerVisible = isTrackerVisible;

    const mobileRailId = ++nextMobileRailId;
    this.#tracker.id = `holdem-mobile-tracker-panel-${mobileRailId}`;
    this.#log.id = `holdem-mobile-log-panel-${mobileRailId}`;
    this.#mobileTrackerToggle = this.#createMobileToggle("tracker", signal);
    this.#mobileLogToggle = this.#createMobileToggle("log", signal);
    this.#mobileRailBar.setAttribute("role", "region");
    this.#mobileRailBar.append(this.#mobileTrackerToggle, this.#mobileLogToggle);
    const logHeader = createElement(
      "div",
      "holdem-log-header flex items-baseline justify-between gap-2",
    );
    logHeader.append(this.#logTitle, this.#logCount);
    this.#log.append(logHeader, this.#history);
    this.#setMobilePanel(null);
    this.element.append(this.#mobileRailBar, this.#tracker, this.#log);
    this.element.addEventListener("keydown", (event) => this.#dismissMobilePanel(event), {
      signal,
    });
    this.#syncSummary();
  }

  /**
   * 진행 기록 제목과 건수, 모바일 영역의 접근성 이름과 요약을 새 언어로 표시합니다.
   *
   * @remarks
   * 상세 패널의 내용은 이어서 호출하는 `renderTracker`와 `renderHistory`에서 갱신합니다.
   */
  setLocale(labels: HoldemLabels): void {
    this.#labels = labels;
    this.#syncSummary();
  }

  /** 최근 행동을 최신순으로 표시하고 기록 배지와 모바일 버튼에 전체 건수를 반영합니다. */
  renderHistory(view: SeatTableView, labels: HoldemLabels, isTransitionEnabled: boolean): void {
    renderActionHistory(this.#history, view, labels, isTransitionEnabled);
    this.#labels = labels;
    this.#logCountValue = view.log.length;
    this.#syncLogCount();
  }

  /** 표시 설정에 맞춰 트래커 슬롯과 모바일 요약을 함께 갱신합니다. */
  renderTracker(hint: HandHint | null, isTrackerVisible: boolean, labels: HoldemLabels): void {
    if (isTrackerVisible) {
      this.#tracker.replaceChildren(renderDeckTracker(hint, labels));
    } else {
      this.#tracker.replaceChildren();
    }

    this.#hint = hint;
    this.#isTrackerVisible = isTrackerVisible;
    this.#labels = labels;
    this.#syncTrackerSummary();
  }

  /** 초기화하거나 언어를 바꿀 때 현재 상태로 제목과 두 패널의 요약을 갱신합니다. */
  #syncSummary() {
    this.#logTitle.textContent = this.#labels.log;
    this.#mobileRailBar.setAttribute("aria-label", this.#labels.mobileRailLabel);
    this.#syncLogCount();
    this.#syncTrackerSummary();
  }

  /** 목록에 표시한 행 수와 관계없이 현재 핸드의 전체 기록 건수를 표시합니다. */
  #syncLogCount() {
    this.#logCount.textContent = `${this.#logCountValue}${this.#labels.logCountSuffix}`;
    this.#mobileLogToggle.textContent = `${this.#labels.logShort} (${this.#logCountValue})`;
  }

  /** 트래커 버튼을 갱신하고 트래커를 끄면 펼친 트래커 패널도 접습니다. */
  #syncTrackerSummary() {
    const labels = this.#labels;
    const hint = this.#hint;
    const { trackerToggle, outsLabel } = labels.hint;
    this.#mobileTrackerToggle.hidden = !this.#isTrackerVisible;

    if (this.#isTrackerVisible && hint) {
      const summary = selectTrackerSummary(hint);
      const text = summary
        ? `${summary.outs} ${outsLabel} ${(summary.probability * 100).toFixed(0)}%`
        : formatHandSummary(hint, labels);
      this.#mobileTrackerToggle.textContent = `${trackerToggle} · ${text}`;
    } else {
      this.#mobileTrackerToggle.textContent = trackerToggle;
    }

    if (!this.#isTrackerVisible && this.#mobileActivePanel === "tracker") {
      this.#setMobilePanel(null);
    }
  }

  /** 같은 버튼을 다시 누르면 패널을 접고, 다른 버튼을 누르면 그 패널만 펼칩니다. */
  #createMobileToggle(panel: MobilePanel, signal: AbortSignal) {
    const toggle = createHoldemButton({
      testId: `mobile-${panel}-toggle`,
      className: `holdem-mobile-rail-toggle ${holdemButtons.secondary} justify-between px-3 text-xs`,
      label: "",
      signal,
      onClick: () => this.#setMobilePanel(this.#mobileActivePanel === panel ? null : panel),
    });
    const { id } = panel === "tracker" ? this.#tracker : this.#log;
    toggle.setAttribute("aria-controls", id);

    return toggle;
  }

  /** 펼침 상태는 모바일 배치에만 반영하고 트래커 표시 설정은 바꾸지 않습니다. */
  #setMobilePanel(panel: MobilePanel | null) {
    const isTrackerOpen = panel === "tracker";
    const isLogOpen = panel === "log";
    this.#mobileActivePanel = panel;
    this.#tracker.dataset.mobileOpen = String(isTrackerOpen);
    this.#mobileTrackerToggle.setAttribute("aria-expanded", String(isTrackerOpen));
    this.#log.dataset.mobileOpen = String(isLogOpen);
    this.#mobileLogToggle.setAttribute("aria-expanded", String(isLogOpen));
  }

  /** 레일 안에서 Escape를 누르면 패널을 접고 포커스를 해당 버튼으로 되돌립니다. */
  #dismissMobilePanel(event: KeyboardEvent) {
    const panel = this.#mobileActivePanel;

    if (event.key !== "Escape" || event.defaultPrevented || event.repeat || panel === null) {
      return;
    }

    event.preventDefault();
    this.#setMobilePanel(null);
    const toggle = panel === "tracker" ? this.#mobileTrackerToggle : this.#mobileLogToggle;
    toggle.focus();
  }
}
