import { bindDialogDismiss } from "./bind-dialog-dismiss.ts";
import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import { createRoomCard } from "./create-room-card.ts";
import type { EndedRoomReason } from "./describe-room-screen.ts";
import type { HoldemP2pLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";
import {
  HoldemRoomLobby,
  type HoldemRoomLobbyCallbacks,
  type HoldemRoomLobbyState,
} from "./holdem-room-lobby.ts";
import { HoldemSegmentGroup } from "./holdem-segment-group.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";

/** 방 UI가 해제될 때까지 전용 테이블 슬롯의 내용을 관리합니다. */
export interface HoldemRoomUiSlots {
  readonly toolbarExtra: HTMLElement;
  readonly stageOverlay: HTMLElement;
}

/** 방 세션을 소유한 컨트롤러가 처리할 사용자 요청을 정의합니다. */
export interface HoldemRoomUiCallbacks extends HoldemRoomLobbyCallbacks {
  readonly onSwitchMode: (mode: "solo" | "p2p") => void;
  readonly onCreateRoom: () => void;
  readonly onJoinRoom: () => void;
  readonly onReturnToLobby: () => void;
}

/** 사용자 언어에 맞는 방 컨트롤을 설정하고 필요하면 방에 참가하지 않고 초대 코드를 미리 입력합니다. */
export interface HoldemRoomUiOptions {
  readonly labels: HoldemP2pLabels;
  readonly callbacks: HoldemRoomUiCallbacks;
  /** 사용자가 직접 편집할 수 있는 초기 닉네임입니다. 생략하면 비워 둡니다. */
  readonly defaultNickname?: string;
  /** 자동으로 참가하지 않고 설정 화면에 미리 채울 초대 코드입니다. 생략하거나 null이면 비워 둡니다. */
  readonly initialRoomCode?: string | null;
  /** 규칙 모달이 열려 있으면 포커스와 Escape 처리를 모달에 맡깁니다. */
  readonly isRulesOpen?: () => boolean;
}

/** 경기 중에 표시할 방 정보와 필요할 때 표시할 알림을 정의합니다. */
export interface HoldemRoomLiveBarState {
  readonly roomCode: string;
  readonly isHost: boolean;
  readonly notice?: string;
}

type RoomCardKind = "setup" | "room" | "ended";

/** 문서 본문에서 Escape를 처리할 방 오버레이를 활성화 순서대로 보관합니다. */
const activeOverlays: HTMLElement[] = [];

function activateOverlay(overlay: HTMLElement) {
  deactivateOverlay(overlay);
  activeOverlays.push(overlay);
}

function deactivateOverlay(overlay: HTMLElement) {
  const index = activeOverlays.indexOf(overlay);
  if (index !== -1) {
    activeOverlays.splice(index, 1);
  }
}

const roomInput =
  "holdem-p2p-input min-h-[44px] w-full rounded-lg border border-control bg-canvas px-3 py-2 text-base/[1.4] font-normal text-ink read-only:bg-panel";

/** 언어를 바꿔도 입력값과 포커스를 유지할 수 있는 레이블을 만듭니다. */
function field(title: Text, input: HTMLInputElement) {
  const label = createElement("label", "holdem-p2p-field grid flex-[1_1_9rem] gap-1 font-semibold");
  label.append(title, input);

  return label;
}

/** 테이블의 두 슬롯에 모드 전환 버튼과 방 카드, 경기 중 사용할 컨트롤을 표시합니다. */
export class HoldemRoomUi {
  readonly #slots: HoldemRoomUiSlots;
  #labels: HoldemP2pLabels;
  #isCopied = false;
  #isNicknameCustomized = false;
  #isRoomCodeCustomized = false;
  #activeCard: RoomCardKind | null = null;
  readonly #isRulesOpen: () => boolean;
  #lastBadge: Pick<HoldemRoomLiveBarState, "roomCode" | "isHost"> | undefined;
  readonly #lifetime = new AbortController();
  readonly #modes;
  readonly #bar = createElement(
    "div",
    [
      "holdem-p2p-bar flex flex-auto flex-wrap items-center gap-2",
      "max-sm:w-full max-sm:gap-1.5 max-sm:[&>button]:flex-auto",
    ].join(" "),
  );
  readonly #badge = createElement(
    "span",
    "holdem-p2p-badge rounded-full bg-panel px-2.5 py-2 font-mono text-xs font-bold tracking-widest text-ink",
    "",
    "room-badge",
  );
  readonly #banner = createElement(
    "p",
    "holdem-p2p-live-banner max-w-full flex-[1_1_100%] rounded-md border-s-3 border-caution bg-caution-surface px-3 py-2 wrap-anywhere text-caution empty:hidden",
    "",
    "p2p-live-banner",
  );
  readonly #setup;
  readonly #subtitle = createElement("p", "holdem-p2p-subtitle break-keep text-ink-muted");
  readonly #nicknameLabel = document.createTextNode("");
  readonly #nickname = createElement("input", roomInput, "", "p2p-nickname");
  readonly #codeLabel = document.createTextNode("");
  readonly #code = createElement("input", `${roomInput} font-mono`, "", "room-code-input");
  readonly #trustNotice = createElement(
    "p",
    "holdem-p2p-notice rounded-md bg-panel p-3 text-sm leading-normal text-ink-muted",
  );
  readonly #lobby: HoldemRoomLobby;
  readonly #invite = createElement("input", roomInput, "", "invite-url");
  readonly #inviteLabel = document.createTextNode("");
  readonly #inviteField = field(this.#inviteLabel, this.#invite);
  readonly #status = createElement("p", "holdem-p2p-status text-ink-muted empty:hidden");
  readonly #alert = createElement(
    "p",
    "holdem-p2p-alert rounded-md border-s-3 border-danger bg-danger-surface p-3 leading-normal font-semibold text-danger empty:hidden",
  );
  readonly #create: HTMLButtonElement;
  readonly #join: HTMLButtonElement;
  readonly #copy: HTMLButtonElement;
  readonly #leave: HTMLButtonElement;
  readonly #return: HTMLButtonElement;
  readonly #ended;
  #endedReason: EndedRoomReason = "host-disconnected";
  readonly #endedActions = createElement("div", "flex flex-wrap gap-2 *:flex-auto");
  readonly #backToSetup: HTMLButtonElement;
  readonly #backToSolo: HTMLButtonElement;

  /**
   * 솔로 모드에서 모드 전환 버튼을 배치하고 재사용할 방 컨트롤을 준비합니다.
   *
   * @throws 슬롯 초기화에 실패하면 리스너와 추가한 노드를 제거한 뒤 원래 오류를 동기적으로 던집니다.
   */
  constructor(
    slots: HoldemRoomUiSlots,
    {
      labels,
      callbacks,
      defaultNickname,
      initialRoomCode,
      isRulesOpen = () => false,
    }: HoldemRoomUiOptions,
  ) {
    const { signal } = this.#lifetime;
    this.#slots = slots;
    this.#labels = labels;
    this.#isRulesOpen = isRulesOpen;
    const onCloseToSolo = () => callbacks.onSwitchMode("solo");
    const cardOptions = { closeLabel: labels.close, onClose: onCloseToSolo, signal };
    this.#setup = createRoomCard({ testId: "p2p-lobby", ...cardOptions });
    this.#ended = createRoomCard({ testId: "p2p-ended", ...cardOptions });

    this.#modes = new HoldemSegmentGroup<"solo" | "p2p">({
      className: "holdem-mode-switch",
      testId: "mode-switch",
      label: labels.modeSwitch,
      options: [
        { value: "solo", label: labels.soloMode, testId: "mode-solo" },
        { value: "p2p", label: labels.p2pMode, testId: "mode-p2p" },
      ],
      signal,
      onSelect: (value) => {
        if (value === "solo" && this.#activeCard === "room") {
          this.#lobby.requestClose("solo", this.#modes.getButton("solo"));
          return;
        }

        callbacks.onSwitchMode(value);
      },
    });
    this.#banner.setAttribute("role", "status");
    this.#alert.setAttribute("role", "alert");
    this.#status.setAttribute("role", "status");

    this.#nickname.maxLength = 24;
    this.#nickname.value = defaultNickname ?? "";
    this.#nickname.addEventListener(
      "input",
      () => {
        this.#isNicknameCustomized = true;
      },
      { signal },
    );
    this.#code.addEventListener(
      "input",
      () => {
        this.#isRoomCodeCustomized = true;
      },
      { signal },
    );
    this.#create = this.#button(
      "create-room",
      callbacks.onCreateRoom,
      `holdem-p2p-primary ${holdemButtons.primary}`,
    );
    this.#join = this.#button("join-room", callbacks.onJoinRoom);
    const joinRow = createElement("div", `${holdemSurfaces.roomRow} border-t border-line pt-4`);
    joinRow.append(field(this.#codeLabel, this.#code), this.#join);
    this.#code.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Enter" && event.isComposing === false) {
          event.preventDefault();
          this.#join.click();
        }
      },
      { signal },
    );
    this.#setup.element.append(
      this.#subtitle,
      field(this.#nicknameLabel, this.#nickname),
      this.#create,
      joinRow,
      this.#trustNotice,
    );

    this.#lobby = new HoldemRoomLobby({
      callbacks,
      signal,
      onCloseToSolo,
      isRulesOpen: () => this.#isModalOpen(),
    });
    this.#invite.readOnly = true;
    this.#copy = this.#button("copy-invite", callbacks.onCopyInvite);
    this.#return = this.#button("return-lobby", callbacks.onReturnToLobby);
    this.#leave = this.#button("leave-room", () => {
      if (this.#activeCard === "room") {
        this.#lobby.requestClose("setup", this.#leave);
        return;
      }

      callbacks.onLeaveRoom();
    });

    this.#backToSetup = this.#button("back-setup", callbacks.onLeaveRoom, holdemButtons.primary);
    this.#backToSolo = this.#button("back-solo", onCloseToSolo);
    this.#endedActions.append(this.#backToSetup, this.#backToSolo);
    this.#ended.element.append(this.#endedActions);

    try {
      this.#applyLabels();
      slots.toolbarExtra.append(this.#modes.element);
      this.setMode("solo");
      this.#code.value = initialRoomCode ?? "";

      const focusRoot = slots.stageOverlay.closest(".holdem-app") ?? slots.stageOverlay;
      focusRoot.addEventListener(
        "focusin",
        () => {
          if (this.#activeCard !== null) {
            activateOverlay(slots.stageOverlay);
          }
        },
        { signal },
      );

      bindDialogDismiss({
        backdrop: slots.stageOverlay,
        signal,
        canDismissEscape: () => this.#canDismissEscape(),
        canDismissBackdrop: () => this.#activeCard === "setup" || this.#activeCard === "ended",
        onDismiss: (reason) => {
          if (this.#activeCard !== "room") {
            onCloseToSolo();
          } else if (reason === "escape") {
            if (this.#lobby.isDisbandConfirmOpen()) {
              this.#lobby.dismissDisbandConfirm();
            } else {
              this.#lobby.requestClose();
            }
          }
        },
      });
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  /** 방 문구를 바꾸고 사용자가 편집하지 않은 닉네임만 새 기본값으로 갱신합니다. */
  setLocale(labels: HoldemP2pLabels, defaultNickname?: string): void {
    this.#labels = labels;
    this.#modes.setGroupLabel(labels.modeSwitch);
    this.#modes.setLabels((mode) => (mode === "solo" ? labels.soloMode : labels.p2pMode));

    if (!this.#isNicknameCustomized && defaultNickname !== undefined) {
      this.#nickname.value = defaultNickname;
    }

    this.#applyLabels();
  }

  /** 컨트롤러의 모드를 반영하고 솔로로 돌아가면 방 UI가 쓰던 두 영역을 비웁니다. */
  setMode(mode: "solo" | "p2p"): void {
    this.#modes.setSelected(mode);

    if (mode === "solo") {
      const isOverlayPreviouslyOpen = this.#activeCard !== null;
      const previousActive = document.activeElement;
      const canRestoreFocus = isOverlayPreviouslyOpen && this.#canManageFocus(previousActive);
      this.#resetOverlay();
      if (!this.#isRoomCodeCustomized) {
        this.#code.value = "";
      }

      this.clearSessionUi();
      this.#slots.stageOverlay.replaceChildren();
      if (canRestoreFocus) {
        this.#modes.getButton("solo")?.focus();
      }
    }
  }

  /** 다음 연결에 사용할 닉네임을 입력한 그대로 반환합니다. */
  getNickname(): string {
    return this.#nickname.value;
  }

  /** 컨트롤러가 검증할 수 있도록 방 코드를 입력한 그대로 반환합니다. */
  getRoomCodeInput(): string {
    return this.#code.value;
  }

  /** 복사할 초대 링크를 갱신하고 로비가 열려 있을 때만 QR 코드도 갱신합니다. */
  setInviteUrl(url: string): void {
    this.#invite.value = url;

    if (this.#lobby.element.parentElement === this.#slots.stageOverlay) {
      this.#lobby.setInviteUrl(url);
    }
  }

  /** 클립보드에 복사할 현재 초대 링크를 반환합니다. */
  getInviteUrl(): string {
    return this.#invite.value;
  }

  /** 클립보드 복사에 실패하면 직접 복사할 수 있도록 읽기 전용 초대 링크를 표시합니다. */
  selectInviteInput(): void {
    const previousActive = document.activeElement;
    if (!this.isOverlayOpen() && this.#inviteField.parentElement !== this.#bar) {
      this.#bar.append(this.#inviteField);
    }

    if (this.#lobby.isDisbandConfirmOpen() || !this.#canManageFocus(previousActive)) {
      return;
    }

    this.#invite.focus();
    this.#invite.select();
  }

  /** 로비와 경기 화면 사이를 전환해도 두 복사 버튼의 상태를 동일하게 유지합니다. */
  setCopied(isCopied: boolean): void {
    this.#isCopied = isCopied;
    const text = isCopied ? this.#labels.copied : this.#labels.copyInvite;
    this.#copy.textContent = text;
    this.#lobby.setCopyLabel(text);
  }

  /** 연결 중에는 설정 양식을 잠그고 연결을 취소할 수 있도록 합니다. */
  showSetup({
    alert = "",
    isConnecting = false,
  }: { readonly alert?: string; readonly isConnecting?: boolean } = {}): void {
    // 브라우저가 비활성화된 컨트롤에서 즉시 포커스를 해제할 수 있습니다.
    const focused = document.activeElement;
    this.#create.disabled = isConnecting;
    this.#join.disabled = isConnecting;
    this.#nickname.disabled = isConnecting;
    this.#code.disabled = isConnecting;

    if (isConnecting) {
      if (
        this.#activeCard === "setup" &&
        (focused instanceof HTMLButtonElement || focused instanceof HTMLInputElement) &&
        this.#setup.element.contains(focused) &&
        focused.disabled &&
        this.#canManageFocus(focused)
      ) {
        this.#setup.closeButton.focus();
      }

      if (this.#bar.firstElementChild !== this.#leave) {
        this.#bar.replaceChildren(this.#leave);
      }
      if (this.#bar.parentElement !== this.#slots.toolbarExtra) {
        this.#slots.toolbarExtra.append(this.#bar);
      }
    } else {
      this.#bar.remove();
    }

    this.#showCard(
      "setup",
      this.#setup.element,
      this.#setup.closeButton,
      isConnecting ? this.#labels.connecting : "",
      alert,
    );
  }

  /** 방 초대 링크와 좌석, 호스트가 할 수 있는 행동을 표시합니다. */
  showRoom(state: HoldemRoomLobbyState): void {
    this.#showBar(state.roomCode, state.isHost);

    if (this.#badge.parentElement !== this.#bar || this.#banner.parentElement === this.#bar) {
      this.#bar.replaceChildren(this.#badge, this.#copy, this.#leave);
    }

    this.#invite.value = state.inviteUrl;
    this.#lobby.attachInviteField(this.#inviteField);
    this.#lobby.render(state, this.#labels);
    this.#showCard(
      "room",
      this.#lobby.element,
      this.#lobby.closeButton,
      state.status,
      state.alert ?? "",
    );
  }

  /** 경기를 위해 테이블 위의 오버레이를 비우고 화면을 갱신해도 경기 컨트롤을 유지합니다. */
  showLiveBar({ roomCode, isHost, notice = "" }: HoldemRoomLiveBarState): void {
    this.#resetOverlay();
    this.#lobby.setInviteUrl("");
    this.#showBar(roomCode, isHost);
    this.#return.hidden = !isHost;

    if (this.#banner.parentElement !== this.#bar) {
      this.#slots.stageOverlay.replaceChildren();
      this.#bar.replaceChildren(this.#badge, this.#copy, this.#return, this.#leave, this.#banner);
    }

    this.showLiveNotice(notice);
  }

  /** 참가 거절 또는 호스트 연결 종료를 알리고 복귀 방법을 안내합니다. */
  showEnded(status: string, alert = "", reason: EndedRoomReason = "host-disconnected"): void {
    this.clearSessionUi();
    this.#endedReason = reason;
    this.#renderEndedTitle();
    this.#showCard("ended", this.#ended.element, this.#ended.closeButton, status, alert);
  }

  /** 오버레이를 다시 열지 않고 실시간으로 변경 사항을 알립니다. */
  showLiveNotice(message: string): void {
    this.#banner.textContent = message;
  }

  /** 방 카드가 테이블을 덮고 있는지 반환합니다. */
  isOverlayOpen(): boolean {
    return this.#slots.stageOverlay.childElementCount > 0;
  }

  /** 모드 전환 버튼은 유지하고 세션 컨트롤과 초대 QR 코드, 복사 결과 표시를 지웁니다. */
  clearSessionUi(): void {
    this.#lastBadge = undefined;
    this.#bar.remove();
    this.#bar.replaceChildren();
    this.#lobby.setInviteUrl("");
    this.setCopied(false);
  }

  /** 모든 이벤트 리스너를 해제하고 두 슬롯에서 방 UI가 추가한 노드를 제거합니다. */
  dispose(): void {
    if (this.#lifetime.signal.aborted) {
      return;
    }

    this.#lifetime.abort();
    this.#resetOverlay();
    this.#modes.element.remove();
    this.#bar.remove();
    this.#setup.element.remove();
    this.#lobby.element.remove();
    this.#ended.element.remove();
  }

  /** 다른 테이블의 모달도 포커스와 Escape를 우선 처리합니다. */
  #isModalOpen() {
    return (
      this.#isRulesOpen() || document.querySelector('[role="dialog"][aria-modal="true"]') !== null
    );
  }

  /** 앱 밖의 컨트롤을 보호하고 포커스가 없는 경우 마지막 활성 오버레이에 Escape를 맡깁니다. */
  #canDismissEscape() {
    if (this.#activeCard === null || this.#isModalOpen()) {
      return false;
    }

    const lastActiveOverlay = activeOverlays.at(-1) ?? null;
    const app = this.#slots.stageOverlay.closest(".holdem-app");
    if (app === null) {
      return lastActiveOverlay === null || lastActiveOverlay === this.#slots.stageOverlay;
    }

    const active = document.activeElement;
    const activeApp = active instanceof Element ? active.closest(".holdem-app") : null;
    if (activeApp !== null) {
      return activeApp === app;
    }

    if (active !== null && active !== document.body && active !== document.documentElement) {
      return false;
    }

    return lastActiveOverlay === this.#slots.stageOverlay;
  }

  /** 비동기 작업이 끝나도 다른 테이블이나 앱 밖의 포커스를 유지합니다. */
  #canManageFocus(active: Element | null = document.activeElement) {
    if (this.#isModalOpen()) {
      return false;
    }

    const app = this.#slots.stageOverlay.closest(".holdem-app");
    return (
      app === null ||
      active === null ||
      active === document.body ||
      active === document.documentElement ||
      app.contains(active)
    );
  }

  /** 방 카드를 닫을 때 이 테이블의 해산 확인 상태와 Escape 처리 권한을 해제합니다. */
  #resetOverlay() {
    this.#activeCard = null;
    this.#bar.removeAttribute("data-lobby-hidden");
    this.#lobby.resetDisbandConfirm();
    deactivateOverlay(this.#slots.stageOverlay);
  }

  /** 처음 표시할 때와 언어를 변경할 때 같은 컨트롤에 현재 상태에 맞는 문구를 적용합니다. */
  #applyLabels() {
    const labels = this.#labels;
    this.#setup.title.textContent = labels.title;
    this.#setup.setCloseLabel(labels.close);
    this.#subtitle.textContent = labels.subtitle;
    this.#nicknameLabel.data = labels.nickname;
    this.#nickname.placeholder = labels.nicknamePlaceholder;
    this.#create.textContent = labels.createRoom;
    this.#codeLabel.data = labels.roomCode;
    this.#code.placeholder = labels.roomCodePlaceholder;
    this.#join.textContent = labels.joinRoom;
    this.#trustNotice.textContent = labels.trustNotice;

    this.#lobby.setLocale(labels);
    this.#inviteLabel.data = labels.inviteUrl;
    this.setCopied(this.#isCopied);
    this.#return.textContent = labels.returnToLobby;
    this.#leave.textContent = labels.leaveRoom;
    this.#renderEndedTitle();
    this.#ended.setCloseLabel(labels.close);
    this.#backToSetup.textContent = labels.backToSetup;
    this.#backToSolo.textContent = labels.backToSolo;
    this.#renderBadge();
  }

  /**
   * 참가 거절(`rejected`)은 방이 계속 열려 있을 수 있어 중립 제목인 `labels.title`을 쓰고
   * 본문에 거절 사유를 표시합니다. 호스트 연결이 끊긴 경우(`host-disconnected`)에만
   * `labels.endedTitle`로 연결 종료를 알립니다.
   */
  #renderEndedTitle() {
    this.#ended.title.textContent =
      this.#endedReason === "rejected" ? this.#labels.title : this.#labels.endedTitle;
  }

  /** 테스트 ID와 스타일에 같은 접두사를 붙이고 클릭 이벤트는 컨트롤러에 전달하지 않습니다. */
  #button(testId: string, click: () => void, classes = holdemButtons.secondary) {
    return createHoldemButton({
      className: `holdem-${testId} ${classes}`,
      label: "",
      testId,
      onClick: click,
      signal: this.#lifetime.signal,
    });
  }

  /** 언어를 바꿔도 마지막으로 표시한 역할과 방 코드를 유지합니다. */
  #renderBadge() {
    if (!this.#lastBadge) {
      return;
    }

    const { roomCode, isHost } = this.#lastBadge;
    this.#badge.textContent = `${isHost ? this.#labels.roleHost : this.#labels.roleGuest} / ${roomCode}`;
  }

  /** 로비와 경기 중 도구 모음에서 같은 역할 배지를 사용합니다. */
  #showBar(roomCode: string, isHost: boolean) {
    this.#lastBadge = { roomCode, isHost };
    this.#renderBadge();

    if (this.#bar.parentElement === null) {
      this.#slots.toolbarExtra.append(this.#bar);
    }
  }

  /** 카드가 바뀔 때만 포커스를 옮기고 같은 카드의 상태와 경고는 제자리에서 갱신합니다. */
  #showCard(
    kind: RoomCardKind,
    card: HTMLElement,
    closeButton: HTMLButtonElement,
    status: string,
    alert: string,
  ) {
    const isCardChanged = this.#activeCard !== kind;
    const previousActive = document.activeElement;
    const canFocusCard = isCardChanged && this.#canManageFocus(previousActive);
    if (isCardChanged && this.#activeCard === "room") {
      this.#lobby.resetDisbandConfirm();
    }
    this.#activeCard = kind;
    this.#bar.classList.toggle(holdemSurfaces.hideInLobby, kind === "room");
    this.#bar.toggleAttribute("data-lobby-hidden", kind === "room");
    this.#status.textContent = status;
    this.#alert.textContent = alert;

    if (this.#status.parentElement !== card) {
      if (kind === "ended") {
        this.#endedActions.before(this.#status, this.#alert);
      } else {
        card.append(this.#status, this.#alert);
      }
    }

    const overlay = this.#slots.stageOverlay;

    if (card.parentElement !== overlay) {
      overlay.replaceChildren(card);
      activateOverlay(overlay);
    }

    if (canFocusCard) {
      closeButton.focus();
    }
  }
}
