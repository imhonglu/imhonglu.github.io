import type { LobbySeatInfo } from "../types/p2p-protocol.ts";
import { createElement } from "./create-element.ts";
import type { HoldemP2pLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";

/** Dedicated table slots whose contents the room UI owns until disposal. */
export interface HoldemRoomUiSlots {
  readonly toolbarExtra: HTMLElement;
  readonly stageOverlay: HTMLElement;
}

/** User requests handled by the controller that owns the room session. */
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

/** Localized room controls and an optional invitation to prefill without joining. */
export interface HoldemRoomUiOptions {
  readonly labels: HoldemP2pLabels;
  readonly callbacks: HoldemRoomUiCallbacks;
  readonly initialRoomCode?: string | null;
}

/** Lobby contents and permissions for the current viewer. */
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

/** Room identity and optional announcement shown during a match. */
export interface HoldemRoomLiveBarState {
  readonly roomCode: string;
  readonly isHost: boolean;
  readonly notice?: string;
}

const roomCard = [
  "holdem-p2p-card grid w-[min(100%,32rem)] grid-cols-1 gap-3.5 rounded-lg border border-line-strong",
  "bg-elevated p-[clamp(1rem,3vw,1.75rem)] text-ink shadow-modal",
  "[@media(max-width:640px)]:gap-2.5 [@media(max-width:640px)]:p-3.5",
].join(" ");
const roomTitle = "holdem-p2p-title text-[1.375rem] leading-[1.2]";
const roomRow = "holdem-p2p-row flex flex-wrap items-end gap-2";
const roomInput =
  "holdem-p2p-input min-h-[44px] w-full rounded-md border border-control bg-canvas px-3 py-2 text-base/[1.4] font-normal text-ink read-only:bg-panel";
const badge = "rounded-pill bg-panel px-2.5 font-bold text-ink";
const seatTag = `holdem-p2p-tag ${badge} border border-line-strong py-1 text-xs/[1.4]`;
const primaryButton = `holdem-p2p-primary ${holdemButtons.primary}`;

function field(title: string, input: HTMLInputElement) {
  const label = createElement(
    "label",
    "holdem-p2p-field grid flex-[1_1_9rem] gap-1.5 font-semibold",
    title,
  );
  label.append(input);
  return label;
}

/** Presents the mode switch, room cards and live controls in the table's two slots. */
export class HoldemRoomUi {
  readonly #slots: HoldemRoomUiSlots;
  readonly #labels: HoldemP2pLabels;
  readonly #lifetime = new AbortController();
  readonly #solo: HTMLButtonElement;
  readonly #p2p: HTMLButtonElement;
  readonly #bar = createElement(
    "div",
    [
      "holdem-p2p-bar flex flex-auto flex-wrap items-center justify-end gap-2",
      "[@media(max-width:640px)]:w-full [@media(max-width:640px)]:justify-start",
      "[@media(max-width:640px)]:gap-1.5 [@media(max-width:640px)]:[&>button]:flex-auto",
    ].join(" "),
  );
  readonly #badge = createElement(
    "span",
    `holdem-p2p-badge ${badge} py-2 tracking-[0.075em]`,
    "",
    "room-badge",
  );
  readonly #banner = createElement(
    "p",
    "holdem-p2p-live-banner max-w-full flex-[1_1_100%] rounded-sm border-s-[3px] border-ink bg-panel px-3 py-2 wrap-anywhere text-ink empty:hidden",
    "",
    "p2p-live-banner",
  );
  readonly #details = createElement(
    "details",
    "holdem-p2p-diagnostics max-w-full rounded-md border border-line-strong bg-panel px-3 py-2 text-[0.8125rem]",
    "",
    "p2p-diagnostics",
  );
  readonly #events = createElement(
    "ol",
    "holdem-p2p-events mt-2 grid max-h-32 grid-cols-1 gap-1 overflow-auto font-mono text-xs/[1.4]",
  );
  readonly #setup = createElement("section", roomCard, "", "p2p-lobby");
  readonly #nickname = createElement("input", roomInput, "", "p2p-nickname");
  readonly #code = createElement("input", roomInput, "", "room-code-input");
  readonly #room = createElement("section", roomCard, "", "p2p-room");
  readonly #roomCode = createElement(
    "strong",
    "holdem-p2p-code text-[clamp(1.5rem,6vw,2rem)] leading-[1.1] tracking-[0.1em]",
    "",
    "lobby-room-code",
  );
  readonly #invite = createElement("input", roomInput, "", "invite-url");
  readonly #inviteField: HTMLLabelElement;
  readonly #inviteRow = createElement("div", roomRow);
  readonly #seats = createElement("ol", "holdem-p2p-seats mt-2 grid gap-1.5", "", "lobby-seats");
  readonly #status = createElement("p", "holdem-p2p-status text-ink-muted empty:hidden");
  readonly #alert = createElement(
    "p",
    "holdem-p2p-alert rounded-sm border-s-[3px] border-ink bg-panel p-3 leading-[1.5] font-semibold empty:hidden",
  );
  readonly #create: HTMLButtonElement;
  readonly #join: HTMLButtonElement;
  readonly #add: HTMLButtonElement;
  readonly #remove: HTMLButtonElement;
  readonly #start: HTMLButtonElement;
  readonly #copy: HTMLButtonElement;
  readonly #lobbyCopy: HTMLButtonElement;
  readonly #leave: HTMLButtonElement;
  readonly #return: HTMLButtonElement;
  readonly #ended = createElement("section", roomCard, "", "p2p-ended");

  /** Mounts the mode switch in solo mode and prepares the reusable room controls. */
  constructor(
    slots: HoldemRoomUiSlots,
    { labels, callbacks, initialRoomCode }: HoldemRoomUiOptions,
  ) {
    this.#slots = slots;
    this.#labels = labels;

    const modes = createElement(
      "div",
      `holdem-mode-switch ${holdemButtons.track} [@media(max-width:640px)]:w-full`,
      "",
      "mode-switch",
    );
    modes.setAttribute("role", "group");
    modes.setAttribute("aria-label", labels.modeSwitch);
    this.#solo = this.#button(
      "mode-solo",
      labels.soloMode,
      () => callbacks.onSwitchMode("solo"),
      holdemButtons.segment,
    );
    this.#p2p = this.#button(
      "mode-p2p",
      labels.p2pMode,
      () => callbacks.onSwitchMode("p2p"),
      holdemButtons.segment,
    );
    modes.append(this.#solo, this.#p2p);
    this.#banner.setAttribute("role", "status");
    this.#alert.setAttribute("role", "alert");
    this.#status.setAttribute("role", "status");
    this.#details.append(
      createElement(
        "summary",
        "holdem-p2p-summary list-none [&::-webkit-details-marker]:hidden flex min-h-[44px] items-center cursor-pointer font-semibold text-ink-muted",
        labels.diagnosticsTitle,
      ),
      this.#events,
    );

    this.#nickname.placeholder = labels.nicknamePlaceholder;
    this.#nickname.maxLength = 24;
    this.#code.placeholder = labels.roomCodePlaceholder;
    this.#code.value = initialRoomCode ?? "";
    this.#create = this.#button(
      "create-room",
      labels.createRoom,
      callbacks.onCreateRoom,
      primaryButton,
    );
    this.#join = this.#button("join-room", labels.joinRoom, callbacks.onJoinRoom);
    const joinRow = createElement("div", roomRow);
    joinRow.append(field(labels.roomCode, this.#code), this.#join);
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
      createElement("h2", roomTitle, labels.title),
      createElement("p", "holdem-p2p-subtitle text-ink-muted", labels.subtitle),
      field(labels.nickname, this.#nickname),
      this.#create,
      joinRow,
      createElement(
        "p",
        "holdem-p2p-notice rounded-sm bg-panel p-3 text-[0.8125rem] leading-[1.5] text-ink-muted",
        labels.trustNotice,
      ),
    );

    this.#invite.readOnly = true;
    this.#inviteField = field(labels.inviteUrl, this.#invite);
    this.#copy = this.#button("copy-invite", labels.copyInvite, callbacks.onCopyInvite);
    this.#lobbyCopy = this.#button("lobby-copy", labels.copyInvite, callbacks.onCopyInvite);
    this.#inviteRow.append(this.#inviteField, this.#lobbyCopy);
    this.#add = this.#button("add-bot", labels.addBot, callbacks.onAddBot);
    this.#remove = this.#button("remove-bot", labels.removeBot, callbacks.onRemoveBot);
    this.#start = this.#button(
      "start-match",
      labels.startMatch,
      callbacks.onStartMatch,
      primaryButton,
    );
    this.#return = this.#button("return-lobby", labels.returnToLobby, callbacks.onReturnToLobby);
    this.#leave = this.#button("leave-room", labels.leaveRoom, callbacks.onLeaveRoom);
    const actions = createElement(
      "div",
      "holdem-p2p-actions flex flex-wrap items-center gap-2 *:flex-auto [@media(max-width:640px)]:gap-1.5 [@media(max-width:640px)]:*:basis-[45%] [@media(max-width:640px)]:*:px-2",
    );
    actions.append(
      this.#add,
      this.#remove,
      this.#start,
      this.#button("lobby-leave", labels.leaveRoom, callbacks.onLeaveRoom),
    );
    this.#room.append(
      createElement("h2", roomTitle, labels.roomCode),
      this.#roomCode,
      this.#inviteRow,
      createElement("strong", "holdem-p2p-heading", labels.seatsHeading),
      this.#seats,
      actions,
    );
    this.#ended.append(
      createElement("h2", roomTitle, labels.title),
      this.#button("back-setup", labels.backToSetup, callbacks.onLeaveRoom),
      this.#button("back-solo", labels.backToSolo, () => callbacks.onSwitchMode("solo")),
    );

    slots.toolbarExtra.replaceChildren(modes);
    this.setMode("solo");
    this.renderDiagnostics([]);
  }

  /** Reflects the controller's mode and releases both room surfaces on return to solo. */
  setMode(mode: "solo" | "p2p"): void {
    this.#solo.setAttribute("aria-pressed", String(mode === "solo"));
    this.#p2p.setAttribute("aria-pressed", String(mode === "p2p"));
    if (mode === "solo") {
      this.clearSessionUi();
      this.#slots.stageOverlay.replaceChildren();
    }
  }

  /** Returns the nickname as entered for the next connection. */
  getNickname(): string {
    return this.#nickname.value;
  }

  /** Returns the raw room code for validation by the controller. */
  getRoomCodeInput(): string {
    return this.#code.value;
  }

  /** Stores the invitation for both the lobby and live copy controls. */
  setInviteUrl(url: string): void {
    this.#invite.value = url;
  }

  /** Returns the current invitation for the clipboard. */
  getInviteUrl(): string {
    return this.#invite.value;
  }

  /** Exposes the read-only invitation for manual copying if the clipboard fails. */
  selectInviteInput(): void {
    if (!this.isOverlayOpen() && this.#inviteField.parentElement !== this.#bar) {
      this.#bar.append(this.#inviteField);
    }
    this.#invite.focus();
    this.#invite.select();
  }

  /** Keeps both copy buttons in sync across lobby and match transitions. */
  setCopied(isCopied: boolean): void {
    const text = isCopied ? this.#labels.copied : this.#labels.copyInvite;
    this.#copy.textContent = text;
    this.#lobbyCopy.textContent = text;
  }

  /** Locks the setup form while connecting and offers a way to cancel. */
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

  /** Displays the room invitation, seats and available host actions. */
  showRoom(state: HoldemRoomLobbyState): void {
    const { roomCode, inviteUrl, isHost, seats, selfPeerId } = state;
    const labels = this.#labels;
    this.#showBar(roomCode, isHost);
    if (this.#details.parentElement !== this.#room || this.#badge.parentElement !== this.#bar) {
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
        "holdem-p2p-seat flex flex-wrap items-center gap-2 rounded-sm bg-panel px-2.5 py-1.5",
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

  /** Frees the stage for play while keeping live controls stable between updates. */
  showLiveBar({ roomCode, isHost, notice = "" }: HoldemRoomLiveBarState): void {
    this.#showBar(roomCode, isHost);
    this.#return.hidden = !isHost;
    if (this.#details.parentElement !== this.#bar) {
      this.#slots.stageOverlay.replaceChildren();
      this.#bar.replaceChildren(
        this.#badge,
        this.#copy,
        this.#return,
        this.#leave,
        this.#details,
        this.#banner,
      );
    }
    this.showLiveNotice(notice);
  }

  /** Replaces the active room with the reason play ended and recovery actions. */
  showEnded(status: string, alert = ""): void {
    this.clearSessionUi();
    this.#showCard(this.#ended, status, alert);
  }

  /** Announces a live update without reopening the overlay. */
  showLiveNotice(message: string): void {
    this.#banner.textContent = message;
  }

  /** Reports whether a room card covers the table. */
  isOverlayOpen(): boolean {
    return this.#slots.stageOverlay.childElementCount > 0;
  }

  /** Displays public event lines in the supplied order without closing the disclosure. */
  renderDiagnostics(lines: readonly string[]): void {
    const entries = lines.length === 0 ? [this.#labels.diagnosticsEmpty] : lines;
    this.#events.replaceChildren(
      ...entries.map((line) => createElement("li", "holdem-p2p-event", line)),
    );
  }

  /** Clears session controls and copy feedback while keeping the mode switch. */
  clearSessionUi(): void {
    this.#bar.remove();
    this.#bar.replaceChildren();
    this.setCopied(false);
  }

  /** Detaches all listeners and releases the two slots for reuse. */
  dispose(): void {
    if (this.#lifetime.signal.aborted) {
      return;
    }
    this.#lifetime.abort();
    this.#slots.toolbarExtra.replaceChildren();
    this.#slots.stageOverlay.replaceChildren();
  }

  #button(id: string, title: string, click: () => void, classes = holdemButtons.secondary) {
    const button = createElement("button", `holdem-${id} ${classes}`, title, id);
    button.type = "button";
    button.addEventListener("click", () => click(), { signal: this.#lifetime.signal });
    return button;
  }

  /** Shares the same role badge between the lobby and live toolbar. */
  #showBar(roomCode: string, isHost: boolean) {
    this.#badge.textContent = `${isHost ? this.#labels.roleHost : this.#labels.roleGuest} / ${roomCode}`;
    if (this.#bar.parentElement === null) {
      this.#slots.toolbarExtra.append(this.#bar);
    }
  }

  /** Moves the shared live regions and diagnostics only when the active card changes. */
  #showCard(card: HTMLElement, status: string, alert: string) {
    this.#status.textContent = status;
    this.#alert.textContent = alert;
    if (this.#details.parentElement !== card) {
      card.append(this.#status, this.#alert, this.#details);
    }
    const overlay = this.#slots.stageOverlay;
    if (card.parentElement !== overlay) {
      overlay.replaceChildren(card);
    }
  }
}
