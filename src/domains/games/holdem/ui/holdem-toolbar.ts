// cspell:words prefs
import { DEFAULT_HOLDEM_SPEED, HOLDEM_SPEEDS, type HoldemSpeed } from "../constants/pacing.ts";
import { SOLO_SEAT_COUNTS, type SoloSeatCount } from "../constants/solo-seat-counts.ts";
import type { SeatTableView } from "../types/game.ts";
import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import { createTermButton, HOLDEM_TERM_STYLE, HOLDEM_TERM_TARGET } from "./create-term-button.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";
import type { HoldemRulesDialog } from "./holdem-rules-dialog.ts";

/** 매치 시작과 설정 변경을 컨트롤러에 알립니다. */
export interface HoldemToolbarCallbacks {
  /** 현재 인원으로 새 매치를 시작합니다. */
  readonly onNewMatch: () => void;
  /** 선택한 인원으로 새 싱글플레이 매치를 요청합니다. */
  readonly onSeatCountChange?: (seatCount: SoloSeatCount) => void;
  /** 툴바에서 선택한 진행 속도를 알립니다. */
  readonly onSpeedChange?: (speed: HoldemSpeed) => void;
  /** 버튼이나 단축키로 바꾼 음소거 상태를 알립니다. */
  readonly onMuteChange?: (isMuted: boolean) => void;
  /** 내 카드 강조 표시와 족보 배지의 표시 여부를 알립니다. */
  readonly onHintChange?: (isHintEnabled: boolean) => void;
  /** 덱 트래커의 표시 여부를 알립니다. */
  readonly onTrackerChange?: (isTrackerVisible: boolean) => void;
}

/** 매치 시작 전에 툴바에 표시할 설정입니다. */
export interface HoldemToolbarPreferences {
  /** @defaultValue `2` */
  readonly initialSeatCount?: SoloSeatCount;
  /** @defaultValue `"normal"` */
  readonly initialSpeed?: HoldemSpeed;
  /** @defaultValue `false` */
  readonly isInitiallyMuted?: boolean;
  /** @defaultValue `true` */
  readonly isHintInitiallyEnabled?: boolean;
  /** @defaultValue `true` */
  readonly isTrackerInitiallyVisible?: boolean;
}

/** 테이블이 소유한 규칙 창과 입력 처리 수명을 공유합니다. */
export interface HoldemToolbarOptions {
  readonly labels: HoldemLabels;
  readonly rules: Pick<HoldemRulesDialog, "toggleButton" | "setLocale" | "isOpen" | "toggle">;
  readonly signal: AbortSignal;
  readonly preferences: HoldemToolbarPreferences;
  readonly callbacks: HoldemToolbarCallbacks;
  readonly playClick: () => void;
  readonly applySpeed: (speed: HoldemSpeed) => void;
  readonly readMuted: () => boolean | undefined;
  readonly applyMuted: (isMuted: boolean) => void;
  /** 힌트가 변경되면 마지막 핸드를 연출 없이 다시 그립니다. */
  readonly refreshHint: () => void;
  /** 트래커를 갱신하고 용어 설명의 위치를 맞춥니다. */
  readonly refreshTracker: () => void;
}

/** 싱글플레이 조작부의 표시 여부와 매치 시작 권한입니다. */
export interface HoldemToolbarPermissions {
  /** @defaultValue `true` */
  readonly canStartNewMatch?: boolean;
  /** @defaultValue `true` */
  readonly isSoloControlsVisible?: boolean;
}

const compactRow = "flex flex-wrap items-center gap-2 max-sm:gap-1.5";
const toolbarBadge = "rounded-full bg-panel px-2 py-[0.35rem]";
const preferenceToggle = `${holdemButtons.base} inline-flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-control bg-elevated px-2 font-semibold text-ink-muted aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-canvas`;
const hideInLobby = "group-has-[.holdem-overlay:not(:empty)]/app:hidden";

/** 단축키가 입력이나 선택을 방해하지 않도록 편집 영역과 폼 입력 요소를 구분합니다. */
function isInputField(target: EventTarget | null) {
  return (
    (target instanceof HTMLElement && target.isContentEditable) ||
    (target instanceof Element && Boolean(target.closest("input, textarea, select")))
  );
}

/** 키 입력을 직접 처리하는 컨트롤과 툴바 확장 영역을 구분합니다. */
function isKeyboardOwner(target: EventTarget | null) {
  return (
    isInputField(target) ||
    (target instanceof Element && Boolean(target.closest("button, a, .holdem-toolbar-extra")))
  );
}

function toolbarDivider() {
  const divider = createElement(
    "span",
    "holdem-toolbar-divider h-5 w-px shrink-0 bg-line max-sm:hidden",
  );
  divider.setAttribute("aria-hidden", "true");

  return divider;
}

function soundIcon(isMuted: boolean) {
  const icon = createElement(
    "span",
    "holdem-sound-icon inline-flex size-4 flex-none items-center justify-center",
  );
  icon.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  const indicator = isMuted ? "M3 3L21 21" : "M15 8Q19 12 15 16M18 5Q25 12 18 19";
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

/** 매치 설정과 진행 정보, 멀티플레이 확장 영역을 차례가 바뀌어도 유지합니다. */
export class HoldemToolbar {
  /** 규칙 창이 만드는 버튼에도 나머지 토글과 같은 스타일을 적용합니다. */
  static readonly toggleClassName = preferenceToggle;
  /** 테이블 상단에 배치할 툴바입니다. */
  readonly element = createElement(
    "div",
    `holdem-toolbar ${compactRow} border-b border-line pb-2 max-sm:justify-between`,
  );
  /** 키보드로 사용할 수 있는 설정과 액션의 단축키 안내입니다. */
  readonly shortcutHelp = createElement(
    "p",
    `holdem-shortcuts ${hideInLobby} text-center text-xs/[1.4] text-ink-muted`,
  );
  readonly #rules: HoldemToolbarOptions["rules"];
  readonly #options: HoldemToolbarOptions;
  #labels: HoldemLabels;
  readonly #picker = createElement(
    "div",
    `holdem-seat-count ${holdemButtons.track} max-sm:flex-auto`,
  );
  readonly #choices;
  readonly #restart: HTMLButtonElement;
  readonly #matchDivider = toolbarDivider();
  readonly #speedPicker = createElement(
    "div",
    `holdem-speed ${holdemButtons.track} max-sm:flex-auto`,
    "",
    "speed",
  );
  readonly #speedChoices;
  readonly #soundToggle: HTMLButtonElement;
  readonly #soundLabel = createElement("span", "holdem-sound-label");
  readonly #hintToggle: HTMLButtonElement;
  readonly #trackerToggle: HTMLButtonElement;
  #isHintEnabled: boolean;
  #isTrackerVisible: boolean;
  #speed: HoldemSpeed;
  readonly #shortcuts: ReadonlyMap<string, HTMLButtonElement>;
  readonly #turnShortcuts = new Map<string, HTMLButtonElement>();
  readonly #hand = createElement("span", `holdem-hand ${toolbarBadge}`);
  readonly #blinds = createTermButton(
    "table:blinds",
    `holdem-blinds ${toolbarBadge} ${HOLDEM_TERM_STYLE} ${HOLDEM_TERM_TARGET}`,
  );
  readonly #extra = createElement(
    "div",
    `holdem-toolbar-extra ${compactRow} max-w-full justify-between empty:hidden has-[>:nth-child(2)]:flex-auto max-sm:flex-auto`,
    "",
    "toolbar-extra",
  );

  /** 테이블의 수명 신호가 중단되면 툴바 입력도 함께 중단합니다. */
  constructor(options: HoldemToolbarOptions) {
    const { callbacks, signal, rules, playClick, preferences } = options;
    this.#options = options;
    this.#rules = rules;
    this.#labels = options.labels;
    this.#speed = preferences.initialSpeed ?? DEFAULT_HOLDEM_SPEED;
    this.#isHintEnabled = preferences.isHintInitiallyEnabled ?? true;
    this.#isTrackerVisible = preferences.isTrackerInitiallyVisible ?? true;
    const button = (testId: string, classes: string, onClick: () => void) =>
      createHoldemButton({
        testId,
        className: `holdem-${testId} ${classes}`,
        label: "",
        onClick,
        signal,
      });

    this.#picker.setAttribute("role", "group");
    const seatCount = preferences.initialSeatCount ?? SOLO_SEAT_COUNTS[0];
    this.#choices = SOLO_SEAT_COUNTS.map((count) => {
      const choice = button(`seat-count-${count}`, holdemButtons.segment, () => {
        playClick();
        callbacks.onSeatCountChange?.(count);
      });
      choice.setAttribute("aria-pressed", String(count === seatCount));
      choice.disabled = callbacks.onSeatCountChange === undefined;
      this.#picker.append(choice);

      return { count, choice };
    });
    this.#restart = button("new-match", holdemButtons.secondary, () => {
      playClick();
      callbacks.onNewMatch();
    });
    this.#speedPicker.setAttribute("role", "group");
    this.#speedChoices = HOLDEM_SPEEDS.map((speed) => {
      const choice = button(`speed-${speed}`, holdemButtons.segment, () => {
        playClick();
        this.setSpeed(speed);
        callbacks.onSpeedChange?.(speed);
      });
      this.#speedPicker.append(choice);

      return { speed, choice };
    });

    this.#soundToggle = button("sound-toggle", preferenceToggle, () => {
      const isMuted = !(
        options.readMuted() ?? this.#soundToggle.getAttribute("aria-pressed") === "false"
      );
      this.setMuted(isMuted);

      if (!isMuted) {
        playClick();
      }

      callbacks.onMuteChange?.(isMuted);
    });
    this.#hintToggle = button("hint-toggle", preferenceToggle, () => {
      this.setHintEnabled(!this.#isHintEnabled);
      callbacks.onHintChange?.(this.#isHintEnabled);
    });
    this.#trackerToggle = button("tracker-toggle", preferenceToggle, () => {
      this.setTrackerVisible(!this.#isTrackerVisible);
      callbacks.onTrackerChange?.(this.#isTrackerVisible);
    });
    this.#shortcuts = new Map([
      ["h", this.#hintToggle],
      ["t", this.#trackerToggle],
      ["m", this.#soundToggle],
    ]);
    const prefs = createElement(
      "div",
      "holdem-prefs flex flex-wrap items-center gap-1.5 max-sm:w-full",
    );
    prefs.append(
      rules.toggleButton,
      this.#hintToggle,
      this.#trackerToggle,
      this.#speedPicker,
      this.#soundToggle,
    );
    const badges = createElement(
      "div",
      `holdem-badges ${hideInLobby} ms-auto flex flex-wrap items-center gap-2 font-semibold text-ink-muted max-sm:mx-auto max-sm:text-xs/[1.4]`,
    );
    badges.append(this.#hand, this.#blinds);
    this.element.append(
      this.#picker,
      this.#restart,
      this.#matchDivider,
      prefs,
      toolbarDivider(),
      badges,
      this.#extra,
    );
    this.setSpeed(this.#speed);
    this.#hintToggle.setAttribute("aria-pressed", String(this.#isHintEnabled));
    this.#trackerToggle.setAttribute("aria-pressed", String(this.#isTrackerVisible));
    this.setMuted(preferences.isInitiallyMuted ?? false);
    this.setLocale(options.labels);
  }

  /** 버튼과 그룹 이름을 번역하고 열려 있는 규칙 창의 탭을 유지합니다. */
  setLocale(labels: HoldemLabels): void {
    this.#labels = labels;
    this.#picker.setAttribute("aria-label", labels.seatCount);

    for (const { count, choice } of this.#choices) {
      choice.textContent = labels.seats[count];
    }

    this.#restart.textContent = labels.newMatch;
    this.#speedPicker.setAttribute("aria-label", labels.speed);

    for (const { speed, choice } of this.#speedChoices) {
      choice.textContent = labels.speeds[speed];
    }

    this.#applySoundLabel();
    this.#hintToggle.textContent = labels.hint.hintToggle;
    this.#trackerToggle.textContent = labels.hint.trackerToggle;
    this.shortcutHelp.textContent = labels.shortcuts;
    this.#rules.setLocale(labels);
  }

  /** 차례가 바뀌어도 확장 영역과 설정 버튼은 교체하지 않습니다. */
  updateState(
    view: Pick<SeatTableView, "seats" | "config" | "handNumber">,
    { isSoloControlsVisible = true, canStartNewMatch = true }: HoldemToolbarPermissions = {},
  ): void {
    const { config } = view;
    const labels = this.#labels;
    this.#picker.hidden = isSoloControlsVisible === false;
    this.#restart.hidden = isSoloControlsVisible === false;
    this.#matchDivider.hidden = this.#restart.hidden;
    this.#restart.disabled = this.#restart.hidden || canStartNewMatch === false;

    for (const { count, choice } of this.#choices) {
      choice.setAttribute("aria-pressed", String(count === view.seats.length));
      choice.disabled =
        this.#options.callbacks.onSeatCountChange === undefined || this.#restart.disabled;
    }

    this.#hand.textContent = `${labels.hand} #${view.handNumber}`;
    this.#blinds.textContent = `${labels.blinds} ${config.smallBlind}/${config.bigBlind}`;
  }

  /** 현재 카드 연출에 적용할 속도입니다. */
  get speed() {
    return this.#speed;
  }

  /** 힌트 버튼의 현재 선택 상태입니다. */
  get isHintEnabled() {
    return this.#isHintEnabled;
  }

  /** 트래커 버튼의 현재 선택 상태입니다. */
  get isTrackerVisible() {
    return this.#isTrackerVisible;
  }

  /** 진행 속도와 테이블의 속도 표시를 함께 갱신합니다. */
  setSpeed(speed: HoldemSpeed): void {
    this.#speed = speed;
    this.#options.applySpeed(speed);

    for (const { speed: value, choice } of this.#speedChoices) {
      choice.setAttribute("aria-pressed", String(value === speed));
    }
  }

  /** 음소거 상태에 맞춰 아이콘과 접근성 이름을 갱신합니다. */
  setMuted(isMuted: boolean): void {
    if (this.#options.signal.aborted) {
      return;
    }

    this.#options.applyMuted(isMuted);
    this.#soundToggle.setAttribute("aria-pressed", String(!isMuted));
    this.#soundToggle.replaceChildren(soundIcon(isMuted), this.#soundLabel);
    this.#applySoundLabel();
  }

  /** 현재 언어와 음소거 상태에 맞춰 소리 버튼의 문구를 갱신합니다. */
  #applySoundLabel() {
    const isMuted = this.#soundToggle.getAttribute("aria-pressed") === "false";
    this.#soundLabel.textContent = isMuted ? this.#labels.soundOff : this.#labels.soundOn;
  }

  /** 힌트 버튼의 선택을 바꾸고 테이블에 갱신을 요청합니다. */
  setHintEnabled(isHintEnabled: boolean): void {
    if (this.#options.signal.aborted || this.#isHintEnabled === isHintEnabled) {
      return;
    }

    this.#isHintEnabled = isHintEnabled;
    this.#hintToggle.setAttribute("aria-pressed", String(isHintEnabled));
    this.#options.refreshHint();
  }

  /** 트래커 버튼의 선택을 바꾸고 트래커 갱신을 요청합니다. */
  setTrackerVisible(isTrackerVisible: boolean): void {
    if (this.#options.signal.aborted || this.#isTrackerVisible === isTrackerVisible) {
      return;
    }

    this.#isTrackerVisible = isTrackerVisible;
    this.#trackerToggle.setAttribute("aria-pressed", String(isTrackerVisible));
    this.#options.refreshTracker();
  }

  /** 테이블을 연결한 뒤 수명 신호가 중단될 때까지 단축키를 활성화합니다. */
  bindShortcuts(root: HTMLElement, overlay: HTMLElement): void {
    window.addEventListener(
      "keydown",
      (event) => this.#handleShortcut(event, root, overlay.childElementCount > 0),
      { signal: this.#options.signal },
    );
  }

  /** 정산 후 다음 핸드 또는 재경기 버튼에 공통 단축키를 연결합니다. */
  bindNextShortcuts(button: HTMLButtonElement, signal: AbortSignal): void {
    this.bindTurnShortcuts({ n: button, enter: button }, signal);
  }

  /** 차례가 끝나면 이전 액션과 연결한 단축키를 모두 제거합니다. */
  bindTurnShortcuts(
    shortcuts: Readonly<Record<string, HTMLButtonElement>>,
    signal: AbortSignal,
  ): void {
    for (const [key, control] of Object.entries(shortcuts)) {
      this.#turnShortcuts.set(key, control);
    }
    signal.addEventListener("abort", () => this.#turnShortcuts.clear(), { once: true });
  }

  /** 규칙 가이드가 열려 있으면 대기실과 테이블의 단축키를 차단합니다. */
  #handleShortcut(event: KeyboardEvent, root: HTMLElement, hasOverlay: boolean): void {
    if (
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }

    if (event.key === "?" && !isInputField(event.target) && !isInputField(document.activeElement)) {
      event.preventDefault();
      this.setRulesExpanded(!this.#rules.isOpen());
      return;
    }

    if (this.#rules.isOpen()) {
      return;
    }

    const { activeElement } = document;
    const isTermShortcut =
      event.key.length === 1 &&
      event.key !== " " &&
      root.contains(activeElement) &&
      activeElement?.matches("button[data-term]:not([data-term-mode='hover'])");

    if (
      hasOverlay ||
      (!isTermShortcut && (isKeyboardOwner(event.target) || isKeyboardOwner(activeElement)))
    ) {
      return;
    }

    const key = event.key.toLowerCase();
    const action = this.#shortcuts.get(key) ?? this.#turnShortcuts.get(key);

    if (action && action.disabled === false) {
      event.preventDefault();
      action.click();
    }
  }

  /** 확장 컨트롤을 유지할 영역을 반환합니다. */
  getExtraSlot(): HTMLElement {
    return this.#extra;
  }

  /** 규칙 창과 버튼의 펼침 상태를 함께 변경합니다. */
  setRulesExpanded(isOpen: boolean): void {
    if (this.#rules.isOpen() !== isOpen) {
      this.#rules.toggle(isOpen);
    }
  }
}
