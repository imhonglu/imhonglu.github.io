import type { LobbySeatInfo } from "../types/p2p-protocol.ts";
import { createElement } from "./create-element.ts";
import type { HoldemP2pLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";

/** 방 UI가 해제될 때까지 전용 테이블 슬롯의 내용을 관리합니다. */
export interface HoldemRoomUiSlots {
  readonly toolbarExtra: HTMLElement;
  readonly stageOverlay: HTMLElement;
}

/** 방 세션을 소유한 컨트롤러가 처리할 사용자 요청을 정의합니다. */
export interface HoldemRoomUiCallbacks {
  readonly onSwitchMode: (mode: "solo" | "p2p") => void;
  readonly onCreateRoom: () => void;
  readonly onJoinRoom: () => void;
  readonly onAddBot: () => void;
  readonly onRemoveBot: () => void;
  readonly onStartMatch: () => void;
  readonly onReturnToLobby: () => void;
  readonly onLeaveRoom: () => void;
  readonly onCopyInvite: () => void;
}

/** 사용자 언어에 맞는 방 컨트롤을 설정하고 필요하면 방에 참가하지 않고 초대 코드를 미리 입력합니다. */
export interface HoldemRoomUiOptions {
  readonly labels: HoldemP2pLabels;
  readonly callbacks: HoldemRoomUiCallbacks;
  /** 사용자가 직접 편집할 수 있는 초기 닉네임입니다. 생략하면 비워 둡니다. */
  readonly defaultNickname?: string;
  readonly initialRoomCode?: string | null;
}

/** 현재 사용자에게 표시할 로비 내용과 사용자 권한을 정의합니다. */
export interface HoldemRoomLobbyState {
  readonly roomCode: string;
  readonly inviteUrl: string;
  readonly isHost: boolean;
  readonly seats: readonly LobbySeatInfo[];
  readonly selfPeerId: string;
  readonly canAddBot: boolean;
  readonly canRemoveBot: boolean;
  readonly canStartMatch: boolean;
  readonly status: string;
  readonly alert?: string;
}

/** 경기 중에 표시할 방 정보와 필요할 때 표시할 알림을 정의합니다. */
export interface HoldemRoomLiveBarState {
  readonly roomCode: string;
  readonly isHost: boolean;
  readonly notice?: string;
}

const roomCard = [
  "holdem-p2p-card grid w-[min(100%,32rem)] grid-cols-1 gap-3.5 rounded-2xl border border-line-strong",
  "bg-elevated p-[clamp(1rem,3vw,1.75rem)] text-ink shadow-modal",
  "max-sm:gap-2.5 max-sm:p-3.5",
].join(" ");
const roomTitle =
  "holdem-p2p-title text-h3 leading-[1.32] font-semibold tracking-[-0.02em] text-balance break-keep";
const roomRow = "holdem-p2p-row flex flex-wrap items-end gap-2";
const roomInput =
  "holdem-p2p-input min-h-[44px] w-full rounded-lg border border-control bg-canvas px-3 py-2 text-base/[1.4] font-normal text-ink read-only:bg-panel";
const badge = "rounded-full bg-panel px-2.5 font-bold text-ink";
const seatTag = `holdem-p2p-tag ${badge} border border-line-strong py-1 text-xs/[1.4]`;
const primaryButton = `holdem-p2p-primary ${holdemButtons.primary}`;

/** 언어를 바꿔도 입력값과 포커스를 유지할 수 있는 레이블을 만듭니다. */
function field(title: Text, input: HTMLInputElement) {
  const label = createElement(
    "label",
    "holdem-p2p-field grid flex-[1_1_9rem] gap-1.5 font-semibold",
  );
  label.append(title, input);
  return label;
}

/** 테이블의 두 슬롯에 모드 전환 버튼과 방 카드, 경기 중 사용할 컨트롤을 표시합니다. */
export class HoldemRoomUi {
  readonly #slots: HoldemRoomUiSlots;
  #labels: HoldemP2pLabels;
  #isCopied = false;
  #isNicknameCustomized = false;
  #lastBadge: Pick<HoldemRoomLiveBarState, "roomCode" | "isHost"> | undefined;
  readonly #lifetime = new AbortController();
  readonly #modes = createElement(
    "div",
    `holdem-mode-switch ${holdemButtons.track} max-sm:w-full`,
    "",
    "mode-switch",
  );
  readonly #solo: HTMLButtonElement;
  readonly #p2p: HTMLButtonElement;
  readonly #bar = createElement(
    "div",
    [
      "holdem-p2p-bar flex flex-auto flex-wrap items-center justify-end gap-2",
      "max-sm:w-full max-sm:justify-start",
      "max-sm:gap-1.5 max-sm:[&>button]:flex-auto",
    ].join(" "),
  );
  readonly #badge = createElement(
    "span",
    `holdem-p2p-badge ${badge} py-2 font-mono text-xs tracking-widest`,
    "",
    "room-badge",
  );
  readonly #banner = createElement(
    "p",
    "holdem-p2p-live-banner max-w-full flex-[1_1_100%] rounded-md border-s-3 border-caution bg-caution-surface px-3 py-2 wrap-anywhere text-caution empty:hidden",
    "",
    "p2p-live-banner",
  );
  readonly #setup = createElement("section", roomCard, "", "p2p-lobby");
  readonly #setupTitle = createElement("h2", roomTitle);
  readonly #subtitle = createElement("p", "holdem-p2p-subtitle text-ink-muted");
  readonly #nicknameLabel = document.createTextNode("");
  readonly #nickname = createElement("input", roomInput, "", "p2p-nickname");
  readonly #codeLabel = document.createTextNode("");
  readonly #code = createElement("input", roomInput, "", "room-code-input");
  readonly #trustNotice = createElement(
    "p",
    "holdem-p2p-notice rounded-md bg-panel p-3 text-sm leading-normal text-ink-muted",
  );
  readonly #room = createElement("section", roomCard, "", "p2p-room");
  readonly #roomTitle = createElement("h2", roomTitle);
  readonly #roomCode = createElement(
    "strong",
    "holdem-p2p-code font-mono text-h1 leading-tight font-bold tracking-widest",
    "",
    "lobby-room-code",
  );
  readonly #invite = createElement("input", roomInput, "", "invite-url");
  readonly #inviteLabel = document.createTextNode("");
  readonly #inviteField = field(this.#inviteLabel, this.#invite);
  readonly #inviteRow = createElement("div", roomRow);
  readonly #seatsHeading = createElement("strong", "holdem-p2p-heading");
  readonly #seats = createElement("ol", "holdem-p2p-seats mt-2 grid gap-1.5", "", "lobby-seats");
  readonly #status = createElement("p", "holdem-p2p-status text-ink-muted empty:hidden");
  readonly #alert = createElement(
    "p",
    "holdem-p2p-alert rounded-md border-s-3 border-danger bg-danger-surface p-3 leading-normal font-semibold text-danger empty:hidden",
  );
  readonly #create: HTMLButtonElement;
  readonly #join: HTMLButtonElement;
  readonly #add: HTMLButtonElement;
  readonly #remove: HTMLButtonElement;
  readonly #start: HTMLButtonElement;
  readonly #copy: HTMLButtonElement;
  readonly #lobbyCopy: HTMLButtonElement;
  readonly #lobbyLeave: HTMLButtonElement;
  readonly #leave: HTMLButtonElement;
  readonly #return: HTMLButtonElement;
  readonly #ended = createElement("section", roomCard, "", "p2p-ended");
  readonly #endedTitle = createElement("h2", roomTitle);
  readonly #backToSetup: HTMLButtonElement;
  readonly #backToSolo: HTMLButtonElement;

  /**
   * 솔로 모드에서 모드 전환 버튼을 배치하고 재사용할 방 컨트롤을 준비합니다.
   *
   * @throws 슬롯 초기화에 실패하면 리스너와 추가한 노드를 제거한 뒤 원래 오류를 동기적으로 던집니다.
   */
  constructor(
    slots: HoldemRoomUiSlots,
    { labels, callbacks, defaultNickname, initialRoomCode }: HoldemRoomUiOptions,
  ) {
    this.#slots = slots;
    this.#labels = labels;

    this.#modes.setAttribute("role", "group");
    this.#solo = this.#button(
      "mode-solo",
      () => callbacks.onSwitchMode("solo"),
      holdemButtons.segment,
    );
    this.#p2p = this.#button(
      "mode-p2p",
      () => callbacks.onSwitchMode("p2p"),
      holdemButtons.segment,
    );
    this.#modes.append(this.#solo, this.#p2p);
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
      { signal: this.#lifetime.signal },
    );
    this.#code.value = initialRoomCode ?? "";
    this.#create = this.#button("create-room", callbacks.onCreateRoom, primaryButton);
    this.#join = this.#button("join-room", callbacks.onJoinRoom);
    const joinRow = createElement("div", roomRow);
    joinRow.append(field(this.#codeLabel, this.#code), this.#join);
    this.#code.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Enter" && event.isComposing === false) {
          event.preventDefault();
          this.#join.click();
        }
      },
      { signal: this.#lifetime.signal },
    );
    this.#setup.append(
      this.#setupTitle,
      this.#subtitle,
      field(this.#nicknameLabel, this.#nickname),
      this.#create,
      joinRow,
      this.#trustNotice,
    );

    this.#invite.readOnly = true;
    this.#copy = this.#button("copy-invite", callbacks.onCopyInvite);
    this.#lobbyCopy = this.#button("lobby-copy", callbacks.onCopyInvite);
    this.#inviteRow.append(this.#inviteField, this.#lobbyCopy);
    this.#add = this.#button("add-bot", callbacks.onAddBot);
    this.#remove = this.#button("remove-bot", callbacks.onRemoveBot);
    this.#start = this.#button("start-match", callbacks.onStartMatch, primaryButton);
    this.#return = this.#button("return-lobby", callbacks.onReturnToLobby);
    this.#leave = this.#button("leave-room", callbacks.onLeaveRoom);
    this.#lobbyLeave = this.#button("lobby-leave", callbacks.onLeaveRoom);
    const actions = createElement(
      "div",
      "holdem-p2p-actions flex flex-wrap items-center gap-2 *:flex-auto max-sm:gap-1.5 max-sm:*:basis-[45%] max-sm:*:px-2",
    );
    actions.append(this.#add, this.#remove, this.#start, this.#lobbyLeave);
    this.#room.append(
      this.#roomTitle,
      this.#roomCode,
      this.#inviteRow,
      this.#seatsHeading,
      this.#seats,
      actions,
    );
    this.#backToSetup = this.#button("back-setup", callbacks.onLeaveRoom);
    this.#backToSolo = this.#button("back-solo", () => callbacks.onSwitchMode("solo"));
    this.#ended.append(this.#endedTitle, this.#backToSetup, this.#backToSolo);

    try {
      this.#applyLabels();
      slots.toolbarExtra.append(this.#modes);
      this.setMode("solo");
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  /** 방 문구를 바꾸고 사용자가 편집하지 않은 닉네임만 새 기본값으로 갱신합니다. */
  setLocale(labels: HoldemP2pLabels, defaultNickname?: string): void {
    this.#labels = labels;

    if (!this.#isNicknameCustomized && defaultNickname !== undefined) {
      this.#nickname.value = defaultNickname;
    }

    this.#applyLabels();
  }

  /** 컨트롤러의 모드를 반영하고 솔로로 돌아가면 방 UI가 쓰던 두 영역을 비웁니다. */
  setMode(mode: "solo" | "p2p"): void {
    this.#solo.setAttribute("aria-pressed", String(mode === "solo"));
    this.#p2p.setAttribute("aria-pressed", String(mode === "p2p"));
    if (mode === "solo") {
      this.clearSessionUi();
      this.#slots.stageOverlay.replaceChildren();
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

  /** 로비와 경기 화면의 복사 버튼에서 사용할 초대 링크를 저장합니다. */
  setInviteUrl(url: string): void {
    this.#invite.value = url;
  }

  /** 클립보드에 복사할 현재 초대 링크를 반환합니다. */
  getInviteUrl(): string {
    return this.#invite.value;
  }

  /** 클립보드 복사에 실패하면 직접 복사할 수 있도록 읽기 전용 초대 링크를 표시합니다. */
  selectInviteInput(): void {
    if (!this.isOverlayOpen() && this.#inviteField.parentElement !== this.#bar) {
      this.#bar.append(this.#inviteField);
    }
    this.#invite.focus();
    this.#invite.select();
  }

  /** 로비와 경기 화면 사이를 전환해도 두 복사 버튼의 상태를 동일하게 유지합니다. */
  setCopied(isCopied: boolean): void {
    this.#isCopied = isCopied;
    const text = isCopied ? this.#labels.copied : this.#labels.copyInvite;
    this.#copy.textContent = text;
    this.#lobbyCopy.textContent = text;
  }

  /** 연결 중에는 설정 양식을 잠그고 연결을 취소할 수 있도록 합니다. */
  showSetup({
    alert = "",
    isConnecting = false,
  }: { readonly alert?: string; readonly isConnecting?: boolean } = {}): void {
    this.#create.disabled = isConnecting;
    this.#join.disabled = isConnecting;
    this.#nickname.disabled = isConnecting;
    this.#code.disabled = isConnecting;
    if (isConnecting) {
      this.#bar.replaceChildren(this.#leave);
      this.#slots.toolbarExtra.append(this.#bar);
    } else {
      this.#bar.remove();
    }
    this.#showCard(this.#setup, isConnecting ? this.#labels.connecting : "", alert);
  }

  /** 방 초대 링크와 좌석, 호스트가 할 수 있는 행동을 표시합니다. */
  showRoom(state: HoldemRoomLobbyState): void {
    const { roomCode, inviteUrl, isHost, seats, selfPeerId } = state;
    const labels = this.#labels;
    this.#showBar(roomCode, isHost);
    if (this.#badge.parentElement !== this.#bar || this.#banner.parentElement === this.#bar) {
      this.#bar.replaceChildren(this.#badge, this.#copy, this.#leave);
    }
    if (this.#inviteField.parentElement !== this.#inviteRow) {
      this.#inviteRow.prepend(this.#inviteField);
    }
    this.#roomCode.textContent = roomCode;
    this.setInviteUrl(inviteUrl);
    this.#seats.replaceChildren();
    for (const seat of seats) {
      const item = createElement(
        "li",
        "holdem-p2p-seat flex flex-wrap items-center gap-2 rounded-md bg-panel px-2.5 py-1.5",
      );
      item.append(createElement("strong", "holdem-p2p-name flex-[1_1_6rem]", seat.name));
      if (seat.isHost) {
        item.append(createElement("span", seatTag, labels.roleHost));
      }
      if (seat.kind === "bot") {
        item.append(createElement("span", seatTag, labels.botBadge));
      }
      if (seat.id === selfPeerId) {
        item.append(createElement("span", seatTag, labels.youBadge));
      }
      this.#seats.append(item);
    }

    for (const control of [this.#add, this.#remove, this.#start]) {
      control.hidden = isHost === false;
    }
    this.#add.disabled = !state.canAddBot;
    this.#remove.disabled = !state.canRemoveBot;
    this.#start.disabled = !state.canStartMatch;
    this.#showCard(this.#room, state.status, state.alert ?? "");
  }

  /** 경기를 위해 테이블 위의 오버레이를 비우고 화면을 갱신해도 경기 컨트롤을 유지합니다. */
  showLiveBar({ roomCode, isHost, notice = "" }: HoldemRoomLiveBarState): void {
    this.#showBar(roomCode, isHost);
    this.#return.hidden = !isHost;
    if (this.#banner.parentElement !== this.#bar) {
      this.#slots.stageOverlay.replaceChildren();
      this.#bar.replaceChildren(this.#badge, this.#copy, this.#return, this.#leave, this.#banner);
    }
    this.showLiveNotice(notice);
  }

  /** 방 화면을 플레이 종료 사유와 이후에 할 수 있는 행동을 안내하는 화면으로 바꿉니다. */
  showEnded(status: string, alert = ""): void {
    this.clearSessionUi();
    this.#showCard(this.#ended, status, alert);
  }

  /** 오버레이를 다시 열지 않고 실시간으로 변경 사항을 알립니다. */
  showLiveNotice(message: string): void {
    this.#banner.textContent = message;
  }

  /** 방 카드가 테이블을 덮고 있는지 반환합니다. */
  isOverlayOpen(): boolean {
    return this.#slots.stageOverlay.childElementCount > 0;
  }

  /** 모드 전환 버튼은 유지하고 세션 컨트롤과 복사 결과 표시를 지웁니다. */
  clearSessionUi(): void {
    this.#lastBadge = undefined;
    this.#bar.remove();
    this.#bar.replaceChildren();
    this.setCopied(false);
  }

  /** 모든 이벤트 리스너를 해제하고 두 슬롯에서 방 UI가 추가한 노드를 제거합니다. */
  dispose(): void {
    if (this.#lifetime.signal.aborted) {
      return;
    }
    this.#lifetime.abort();
    this.#modes.remove();
    this.#bar.remove();
    this.#setup.remove();
    this.#room.remove();
    this.#ended.remove();
  }

  /** 처음 표시할 때와 언어를 변경할 때 같은 컨트롤에 현재 상태에 맞는 문구를 적용합니다. */
  #applyLabels() {
    const labels = this.#labels;
    this.#modes.setAttribute("aria-label", labels.modeSwitch);
    this.#solo.textContent = labels.soloMode;
    this.#p2p.textContent = labels.p2pMode;
    this.#setupTitle.textContent = labels.title;
    this.#subtitle.textContent = labels.subtitle;
    this.#nicknameLabel.data = labels.nickname;
    this.#nickname.placeholder = labels.nicknamePlaceholder;
    this.#create.textContent = labels.createRoom;
    this.#codeLabel.data = labels.roomCode;
    this.#code.placeholder = labels.roomCodePlaceholder;
    this.#join.textContent = labels.joinRoom;
    this.#trustNotice.textContent = labels.trustNotice;

    this.#roomTitle.textContent = labels.roomCode;
    this.#inviteLabel.data = labels.inviteUrl;
    this.setCopied(this.#isCopied);
    this.#seatsHeading.textContent = labels.seatsHeading;
    this.#add.textContent = labels.addBot;
    this.#remove.textContent = labels.removeBot;
    this.#start.textContent = labels.startMatch;
    this.#lobbyLeave.textContent = labels.leaveRoom;
    this.#return.textContent = labels.returnToLobby;
    this.#leave.textContent = labels.leaveRoom;
    this.#endedTitle.textContent = labels.title;
    this.#backToSetup.textContent = labels.backToSetup;
    this.#backToSolo.textContent = labels.backToSolo;
    this.#renderBadge();
  }

  #button(id: string, click: () => void, classes = holdemButtons.secondary) {
    const button = createElement("button", `holdem-${id} ${classes}`, "", id);
    button.type = "button";
    button.addEventListener("click", () => click(), { signal: this.#lifetime.signal });
    return button;
  }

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

  /** 활성 카드가 바뀔 때만 상태와 경고를 알리는 영역을 옮깁니다. */
  #showCard(card: HTMLElement, status: string, alert: string) {
    this.#status.textContent = status;
    this.#alert.textContent = alert;
    if (this.#status.parentElement !== card) {
      card.append(this.#status, this.#alert);
    }
    const overlay = this.#slots.stageOverlay;
    if (card.parentElement !== overlay) {
      overlay.replaceChildren(card);
    }
  }
}
