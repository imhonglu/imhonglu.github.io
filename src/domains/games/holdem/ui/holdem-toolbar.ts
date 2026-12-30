import { DEFAULT_HOLDEM_SPEED, HOLDEM_SPEEDS, type HoldemSpeed } from "../constants/pacing.ts";
import { SOLO_SEAT_COUNTS, type SoloSeatCount } from "../constants/solo-seat-counts.ts";
import type { SeatTableView } from "../types/game.ts";
import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import { createSegmentGroup } from "./create-segment-group.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";
import type { HoldemRulesDialog } from "./holdem-rules-dialog.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";
import { holdemTypography } from "./holdem-typography.ts";

const COMPACT_TOOLBAR_QUERY = "(width < 40rem)";

let nextSettingsId = 0;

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

/** 버튼 이름은 버튼 자체에 지정하고 아이콘은 보조 기술에서 숨깁니다. */
function toolbarIcon(className: string, pathData: string) {
  const icon = createElement(
    "span",
    `${className} inline-flex size-4 flex-none items-center justify-center`,
  );
  icon.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", pathData);
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "2");
  path.setAttribute("stroke-linejoin", "round");
  path.setAttribute("stroke-linecap", "round");
  svg.append(path);
  icon.append(svg);

  return icon;
}

function soundIcon(isMuted: boolean) {
  const indicator = isMuted ? "M3 3L21 21" : "M15 8Q19 12 15 16M18 5Q25 12 18 19";

  return toolbarIcon("holdem-sound-icon", `M3 9H7L12 5V19L7 15H3Z${indicator}`);
}

function settingsIcon() {
  const hub = "M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0";
  const rim = "M5 12a7 7 0 1 0 14 0a7 7 0 1 0-14 0";
  const teeth =
    "M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1l2.1-2.1M17 7l2.1-2.1";

  return toolbarIcon("holdem-settings-icon", `${hub}${rim}${teeth}`);
}

/** 모드·매치 컨트롤과 소리·설정·규칙 버튼을 차례가 바뀌어도 유지합니다. */
export class HoldemToolbar {
  /** 테이블 상단에 배치할 툴바입니다. */
  readonly element = createElement(
    "div",
    `holdem-toolbar ${holdemSurfaces.compactRow} border-b border-line pb-2 sm:flex-nowrap sm:items-start`,
  );
  /** 키보드로 사용할 수 있는 설정과 액션의 단축키 안내입니다. */
  readonly shortcutHelp = createElement(
    "p",
    `holdem-shortcuts ${holdemSurfaces.hideInLobby} text-center text-xs/[1.4] text-ink-muted max-sm:hidden`,
  );
  readonly #rules: HoldemToolbarOptions["rules"];
  readonly #options: HoldemToolbarOptions;
  #labels: HoldemLabels;
  readonly #primary = createElement(
    "div",
    "holdem-toolbar-primary flex min-w-0 flex-wrap items-center gap-2 max-sm:gap-1.5 has-[.holdem-p2p-bar:not([data-lobby-hidden])]:max-sm:basis-full",
  );
  #isCompact = false;
  #isSoloControlsVisible = true;
  readonly #picker;
  readonly #restart: HTMLButtonElement;
  readonly #matchDivider = toolbarDivider();
  readonly #speedPicker;
  readonly #soundToggle: HTMLButtonElement;
  readonly #soundLabel = createElement("span", "holdem-sound-label sr-only");
  readonly #settingsWrap = createElement("div", "holdem-settings relative");
  readonly #settingsButton: HTMLButtonElement;
  readonly #settingsLabel = createElement("span", "holdem-settings-label max-sm:sr-only");
  readonly #settingsPopover = createElement(
    "div",
    `holdem-settings-popover ${holdemSurfaces.popoverCard} absolute top-full right-0 z-10 mt-1.5 grid w-64 max-w-[calc(100vw-1rem)] gap-3`,
    "",
    "settings-popover",
  );
  readonly #matchSection = createElement(
    "div",
    "holdem-settings-match grid gap-2 border-b border-line pb-3",
  );
  readonly #matchTitle = createElement(
    "span",
    `holdem-settings-match-title ${holdemTypography.microLabel} text-ink-muted`,
  );
  readonly #matchControls = createElement("div", "grid gap-2");
  readonly #displayTitle = createElement(
    "span",
    `holdem-settings-display-title ${holdemTypography.microLabel} text-ink-muted`,
  );
  readonly #displayToggles = createElement("div", "holdem-settings-display grid grid-cols-2 gap-2");
  readonly #speedTitle = createElement(
    "span",
    `holdem-settings-speed-title ${holdemTypography.microLabel} text-ink-muted`,
  );
  readonly #hintToggle: HTMLButtonElement;
  readonly #trackerToggle: HTMLButtonElement;
  #isHintEnabled: boolean;
  #isTrackerVisible: boolean;
  #speed: HoldemSpeed;
  readonly #shortcuts: ReadonlyMap<string, HTMLButtonElement>;
  readonly #turnShortcuts = new Map<string, HTMLButtonElement>();
  readonly #extra = createElement(
    "div",
    `holdem-toolbar-extra ${holdemSurfaces.compactRow} max-w-full empty:hidden has-[>:nth-child(2)]:flex-auto`,
    "",
    "toolbar-extra",
  );

  /** 테이블의 수명 신호가 중단되면 툴바 입력도 함께 중단합니다. */
  constructor(options: HoldemToolbarOptions) {
    const { callbacks, signal, rules, playClick, preferences, labels } = options;
    this.#options = options;
    this.#rules = rules;
    this.#labels = labels;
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

    this.#picker = createSegmentGroup({
      className: "holdem-seat-count max-sm:w-full max-sm:*:flex-auto",
      label: labels.seatCount,
      options: SOLO_SEAT_COUNTS.map((count) => ({
        value: count,
        label: labels.seats[count],
        testId: `seat-count-${count}`,
      })),
      signal,
      onSelect: (count) => {
        playClick();

        if (this.#isCompact) {
          this.closeSettings(true);
        }

        callbacks.onSeatCountChange?.(count);
      },
    });
    this.#picker.setSelected(preferences.initialSeatCount ?? SOLO_SEAT_COUNTS[0]);
    for (const choice of this.#picker.buttons.values()) {
      choice.disabled = callbacks.onSeatCountChange === undefined;
    }

    this.#restart = button("new-match", `${holdemButtons.secondary} max-sm:w-full`, () => {
      playClick();

      if (this.#isCompact) {
        this.closeSettings(true);
      }

      callbacks.onNewMatch();
    });
    this.#speedPicker = createSegmentGroup({
      className: "holdem-speed w-full *:flex-auto",
      testId: "speed",
      label: labels.speed,
      options: HOLDEM_SPEEDS.map((speed) => ({
        value: speed,
        label: labels.speeds[speed],
        testId: `speed-${speed}`,
      })),
      signal,
      onSelect: (speed) => {
        playClick();
        this.setSpeed(speed);
        callbacks.onSpeedChange?.(speed);
      },
    });

    this.#soundToggle = button(
      "sound-toggle",
      `${holdemButtons.toolbarUtility} size-11 p-0`,
      () => {
        const isMuted = !(
          options.readMuted() ?? this.#soundToggle.getAttribute("aria-pressed") === "false"
        );
        this.setMuted(isMuted);

        if (!isMuted) {
          playClick();
        }

        callbacks.onMuteChange?.(isMuted);
      },
    );
    this.#hintToggle = button("hint-toggle", holdemButtons.preferenceToggle, () => {
      this.setHintEnabled(!this.#isHintEnabled);
      callbacks.onHintChange?.(this.#isHintEnabled);
    });
    this.#trackerToggle = button("tracker-toggle", holdemButtons.preferenceToggle, () => {
      this.setTrackerVisible(!this.#isTrackerVisible);
      callbacks.onTrackerChange?.(this.#isTrackerVisible);
    });
    this.#shortcuts = new Map([
      ["h", this.#hintToggle],
      ["t", this.#trackerToggle],
      ["m", this.#soundToggle],
    ]);
    this.#settingsButton = button(
      "settings-toggle",
      `${holdemButtons.toolbarUtility} max-sm:size-11 max-sm:p-0`,
      () => this.#toggleSettings(),
    );
    this.#settingsButton.append(settingsIcon(), this.#settingsLabel);
    this.#buildSettings();
    // 규칙 버튼은 툴바를 거치지 않고 규칙 창을 직접 열기 때문에 클릭도 따로 구독합니다.
    rules.toggleButton.addEventListener("click", () => this.closeSettings(), { signal });

    this.#primary.append(this.#extra, this.#matchDivider);
    const utils = createElement(
      "div",
      "holdem-toolbar-utils ms-auto flex shrink-0 items-center gap-1.5",
    );
    utils.append(this.#soundToggle, this.#settingsWrap, rules.toggleButton);
    this.element.append(this.#primary, utils);

    const compactQuery =
      typeof window.matchMedia === "function" ? window.matchMedia(COMPACT_TOOLBAR_QUERY) : null;
    this.#applyCompactLayout(compactQuery?.matches ?? false);
    if (typeof compactQuery?.addEventListener === "function" && !signal.aborted) {
      const onCompactChange = (event: MediaQueryListEvent) =>
        this.#applyCompactLayout(event.matches);
      compactQuery.addEventListener("change", onCompactChange);
      signal.addEventListener(
        "abort",
        () => compactQuery.removeEventListener?.("change", onCompactChange),
        {
          once: true,
        },
      );
    }

    this.setSpeed(this.#speed);
    this.#hintToggle.setAttribute("aria-pressed", String(this.#isHintEnabled));
    this.#trackerToggle.setAttribute("aria-pressed", String(this.#isTrackerVisible));
    this.setMuted(preferences.isInitiallyMuted ?? false);
    this.setLocale(labels);
  }

  /** 팝오버가 닫혀 있어도 단축키가 동작하도록 설정 컨트롤을 DOM에 유지합니다. */
  #buildSettings() {
    const { signal } = this.#options;
    const popover = this.#settingsPopover;
    popover.id = `holdem-settings-popover-${++nextSettingsId}`;
    popover.setAttribute("role", "region");
    popover.hidden = true;
    this.#settingsButton.setAttribute("aria-expanded", "false");
    this.#settingsButton.setAttribute("aria-controls", popover.id);

    this.#matchSection.append(this.#matchTitle, this.#matchControls);
    this.#displayToggles.setAttribute("role", "group");
    this.#displayToggles.append(this.#hintToggle, this.#trackerToggle);
    const display = createElement("div", "grid gap-1.5");
    display.append(this.#displayTitle, this.#displayToggles);
    const speed = createElement("div", "grid gap-1.5");
    speed.append(this.#speedTitle, this.#speedPicker.element);
    popover.append(this.#matchSection, display, speed);
    this.#settingsWrap.append(this.#settingsButton, popover);

    const closeIfOutside = (event: Event) => {
      if (!(event.target instanceof Node && this.#settingsWrap.contains(event.target))) {
        this.closeSettings();
      }
    };
    document.addEventListener("pointerdown", closeIfOutside, { capture: true, signal });
    document.addEventListener("focusin", closeIfOutside, { capture: true, signal });
    // 용어 설명과 방 카드가 같은 Escape로 함께 닫히지 않도록 창의 캡처 단계에서 먼저 처리합니다.
    window.addEventListener("keydown", (event) => this.#handleSettingsEscape(event), {
      capture: true,
      signal,
    });
  }

  #applyCompactLayout(isCompact: boolean) {
    this.#isCompact = isCompact;
    this.#syncMatchControls();
  }

  /** 화면 폭에 따라 매치 조작부를 옮기고 솔로 모드에서만 해당 구분선을 표시합니다. */
  #syncMatchControls() {
    const target = this.#isCompact ? this.#matchControls : this.#primary;

    if (this.#picker.element.parentElement !== target) {
      target.append(this.#picker.element, this.#restart);
    }

    this.#matchDivider.hidden = this.#isCompact || !this.#isSoloControlsVisible;
    this.#matchSection.hidden = !this.#isCompact || !this.#isSoloControlsVisible;
    this.#picker.element.hidden = !this.#isSoloControlsVisible;
    this.#restart.hidden = !this.#isSoloControlsVisible;
  }

  #toggleSettings() {
    if (!this.#settingsPopover.hidden) {
      this.closeSettings();
      return;
    }

    this.#settingsPopover.hidden = false;
    this.#settingsButton.setAttribute("aria-expanded", "true");
  }

  /**
   * 설정 팝오버를 닫습니다. 이미 닫혀 있으면 포커스도 옮기지 않습니다.
   *
   * @param shouldRestoreFocus - `true`이면 설정 버튼으로 포커스를 되돌립니다.
   */
  closeSettings(shouldRestoreFocus = false): void {
    if (this.#settingsPopover.hidden) {
      return;
    }

    this.#settingsPopover.hidden = true;
    this.#settingsButton.setAttribute("aria-expanded", "false");

    if (shouldRestoreFocus) {
      this.#settingsButton.focus();
    }
  }

  /** 팝오버가 열려 있을 때만 Escape를 소비합니다. */
  #handleSettingsEscape(event: KeyboardEvent) {
    if (
      this.#settingsPopover.hidden ||
      event.key !== "Escape" ||
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }

    // 규칙 창은 닫혀 있어도 빈 배경 요소가 문서에 남습니다.
    if (
      !this.#settingsWrap.contains(document.activeElement) &&
      document.querySelector(".holdem-dialog-backdrop:not([hidden]):not(:empty)")
    ) {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();
    this.closeSettings(true);
  }

  /** 버튼과 그룹 이름을 번역하고 열려 있는 규칙 창의 탭을 유지합니다. */
  setLocale(labels: HoldemLabels): void {
    this.#labels = labels;
    this.#picker.setGroupLabel(labels.seatCount);
    this.#picker.setLabels((count) => labels.seats[count]);
    this.#restart.textContent = labels.newMatch;
    this.#speedPicker.setGroupLabel(labels.speed);
    this.#speedPicker.setLabels((speed) => labels.speeds[speed]);
    this.#speedTitle.textContent = labels.speed;
    this.#applySoundLabel();
    this.#settingsLabel.textContent = labels.settings;
    this.#settingsButton.setAttribute("aria-label", labels.settings);
    this.#settingsButton.title = labels.settings;
    this.#settingsPopover.setAttribute("aria-label", labels.settingsMenu);
    this.#matchTitle.textContent = labels.matchSettings;
    this.#displayTitle.textContent = labels.displaySettings;
    this.#displayToggles.setAttribute("aria-label", labels.displaySettings);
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
    this.#isSoloControlsVisible = isSoloControlsVisible;
    this.#syncMatchControls();
    this.#restart.disabled = !isSoloControlsVisible || !canStartNewMatch;

    const seatCount = [...this.#picker.buttons.keys()].find((count) => count === view.seats.length);
    this.#picker.setSelected(seatCount ?? null);
    for (const choice of this.#picker.buttons.values()) {
      choice.disabled =
        this.#options.callbacks.onSeatCountChange === undefined || this.#restart.disabled;
    }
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
    this.#speedPicker.setSelected(speed);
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
    const label = isMuted ? this.#labels.soundOff : this.#labels.soundOn;
    this.#soundLabel.textContent = label;
    this.#soundToggle.setAttribute("aria-label", label);
    this.#soundToggle.title = label;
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

  /** 규칙 창과 버튼의 펼침 상태를 함께 변경하고 창을 열 때는 설정 팝오버를 닫습니다. */
  setRulesExpanded(isOpen: boolean): void {
    if (isOpen) {
      this.closeSettings();
    }

    if (this.#rules.isOpen() !== isOpen) {
      this.#rules.toggle(isOpen);
    }
  }
}
