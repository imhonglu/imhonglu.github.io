import { MIN_SEATS } from "../constants/holdem.ts";
import { DEFAULT_HOLDEM_SPEED, type HoldemSpeed } from "../constants/pacing.ts";
import { HoldemDiagnostics } from "../engine/holdem-diagnostics.ts";
import { buildRoomInviteUrl } from "../net/build-room-invite-url.ts";
import { generateRoomCode } from "../net/generate-room-code.ts";
import { GuestMatchSession, type GuestSessionSnapshot } from "../net/guest-match-session.ts";
import { HostMatchSession, type HostSessionSnapshot } from "../net/host-match-session.ts";
import { normalizeRoomCode } from "../net/normalize-room-code.ts";
import { type P2pTransport, TrysteroTransport } from "../net/trystero-transport.ts";
import type { PlayerAction } from "../types/game.ts";
import type { HoldemEvent, HoldemObserver } from "../types/observability.ts";
import type { HoldemLabels, HoldemP2pLabels } from "./get-holdem-labels.ts";
import { holdemButtons, type HoldemTableUi } from "./holdem-table-ui.ts";

/** Supplies the shared table, room services and public event observers. */
export interface HoldemP2pControllerOptions {
  /** The caller owns the table and its lifetime. */
  readonly ui: HoldemTableUi;
  /** Localized table and room copy. */
  readonly labels: HoldemLabels;
  /** Opens setup with a prefilled code without connecting. */
  readonly initialRoomCode: string | null;
  /** Suspends or restores the caller's solo session. */
  readonly onModeChange: (mode: "solo" | "p2p") => void;
  /**
   * Retains room events for the diagnostics panel.
   *
   * @defaultValue A new diagnostics instance for this controller.
   */
  readonly diagnostics?: HoldemDiagnostics;
  /** Receives each event after it has been recorded. */
  readonly onEvent?: HoldemObserver;
  /**
   * Supplies timestamps for all room components.
   *
   * @defaultValue `Date.now`
   */
  readonly now?: () => number;
  /**
   * Selects the initial pacing for host bots.
   *
   * @defaultValue `"normal"`
   */
  readonly speed?: HoldemSpeed;
  /** Overrides speed-based bot pacing with a fixed delay in milliseconds. */
  readonly botDelayMs?: number;
  /**
   * Supplies randomness for host deals and bot decisions.
   *
   * @defaultValue `Math.random`
   */
  readonly rng?: () => number;
  /**
   * Opens a room connection that the controller or its session will close.
   *
   * @defaultValue `TrysteroTransport.connect`
   */
  readonly connectTransport?: (
    roomCode: string,
    options: { readonly onEvent?: HoldemObserver; readonly now?: () => number },
  ) => Promise<P2pTransport>;
  /**
   * Generates a new host invitation code.
   *
   * @defaultValue `generateRoomCode`
   */
  readonly generateCode?: () => string;
  /**
   * Supplies the base URL for invitations.
   *
   * @defaultValue `() => window.location.href`
   */
  readonly getLocationUrl?: () => string;
  /**
   * Writes an invitation or rejects to request manual selection.
   *
   * @defaultValue `copyInvitation` using `navigator.clipboard.writeText`.
   */
  readonly copyText?: (text: string) => Promise<void>;
}

type RoomSnapshot = HostSessionSnapshot | GuestSessionSnapshot;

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

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = "",
  id?: string,
) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  if (id) {
    node.dataset.testid = `holdem-${id}`;
  }
  return node;
}

function field(title: string, input: HTMLInputElement) {
  const label = element(
    "label",
    "holdem-p2p-field grid flex-[1_1_9rem] gap-1.5 font-semibold",
    title,
  );
  label.append(input);
  return label;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function warning(labels: HoldemP2pLabels, code: unknown) {
  switch (code) {
    case "peer-connect-failed":
      return labels.peerConnectWarning;
    case "relay-failed":
      return labels.relayWarning;
    case "send-failed":
      return labels.sendWarning;
    default:
      return labels.connectFailed;
  }
}

/** Only display public identifiers, never message bodies or table data. */
function eventLine(event: HoldemEvent) {
  const code = "code" in event ? event.code : undefined;
  const peer =
    "peerId" in event
      ? event.peerId
      : "hostPeerId" in event
        ? event.hostPeerId
        : "selfPeerId" in event
          ? event.selfPeerId
          : undefined;
  const detail = [code, peer].filter(Boolean).join("/");
  return `[${event.scope}] ${event.type}${detail ? ` (${detail})` : ""}`;
}

async function copyInvitation(text: string) {
  if (navigator.clipboard === undefined) {
    throw new Error("Clipboard unavailable.");
  }
  await navigator.clipboard.writeText(text);
}

/** Owns room setup, one pending connection or session, and the table's multiplayer controls. */
export class HoldemP2pController {
  readonly #ui: HoldemTableUi;
  readonly #labels: HoldemP2pLabels;
  readonly #onModeChange: HoldemP2pControllerOptions["onModeChange"];
  readonly #diagnostics: HoldemDiagnostics;
  readonly #unsubscribe: () => void;
  readonly #onEvent: HoldemObserver | undefined;
  readonly #now: () => number;
  readonly #botDelayMs: number | undefined;
  #speed: HoldemSpeed;
  readonly #rng: () => number;
  readonly #connectTransport: NonNullable<HoldemP2pControllerOptions["connectTransport"]>;
  readonly #generateCode: () => string;
  readonly #getLocationUrl: () => string;
  readonly #copyText: (text: string) => Promise<void>;
  readonly #lifetime = new AbortController();
  readonly #solo: HTMLButtonElement;
  readonly #p2p: HTMLButtonElement;
  readonly #bar = element(
    "div",
    [
      "holdem-p2p-bar flex flex-auto flex-wrap items-center justify-end gap-2",
      "[@media(max-width:640px)]:w-full [@media(max-width:640px)]:justify-start",
      "[@media(max-width:640px)]:gap-1.5 [@media(max-width:640px)]:[&>button]:flex-auto",
    ].join(" "),
  );
  readonly #badge = element(
    "span",
    `holdem-p2p-badge ${badge} py-2 tracking-[0.075em]`,
    "",
    "room-badge",
  );
  readonly #banner = element(
    "p",
    "holdem-p2p-live-banner max-w-full flex-[1_1_100%] rounded-sm border-s-[3px] border-ink bg-panel px-3 py-2 wrap-anywhere text-ink empty:hidden",
    "",
    "p2p-live-banner",
  );
  readonly #details = element(
    "details",
    "holdem-p2p-diagnostics max-w-full rounded-md border border-line-strong bg-panel px-3 py-2 text-[0.8125rem]",
    "",
    "p2p-diagnostics",
  );
  readonly #events = element(
    "ol",
    "holdem-p2p-events mt-2 grid max-h-32 grid-cols-1 gap-1 overflow-auto font-mono text-xs/[1.4]",
  );
  readonly #setup = element("section", roomCard, "", "p2p-lobby");
  readonly #nickname = element("input", roomInput, "", "p2p-nickname");
  readonly #code = element("input", roomInput, "", "room-code-input");
  readonly #room = element("section", roomCard, "", "p2p-room");
  readonly #roomCode = element(
    "strong",
    "holdem-p2p-code text-[clamp(1.5rem,6vw,2rem)] leading-[1.1] tracking-[0.1em]",
    "",
    "lobby-room-code",
  );
  readonly #invite = element("input", roomInput, "", "invite-url");
  readonly #inviteField: HTMLLabelElement;
  readonly #inviteRow = element("div", roomRow);
  readonly #seats = element("ol", "holdem-p2p-seats mt-2 grid gap-1.5", "", "lobby-seats");
  readonly #status = element("p", "holdem-p2p-status text-ink-muted empty:hidden");
  readonly #alert = element(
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
  readonly #ended = element("section", roomCard, "", "p2p-ended");
  #mode: "solo" | "p2p" = "solo";
  #session: HostMatchSession | GuestMatchSession | undefined;
  #generation = 0;
  #copyTimer: ReturnType<typeof setTimeout> | undefined;

  /** Installs the mode switch and opens setup for an invitation. */
  constructor(options: HoldemP2pControllerOptions) {
    this.#ui = options.ui;
    this.#labels = options.labels.p2p;
    this.#onModeChange = options.onModeChange;
    this.#diagnostics = options.diagnostics ?? new HoldemDiagnostics();
    this.#onEvent = options.onEvent;
    this.#now = options.now ?? Date.now;
    this.#botDelayMs = options.botDelayMs;
    this.#speed = options.speed ?? DEFAULT_HOLDEM_SPEED;
    this.#rng = options.rng ?? Math.random;
    this.#connectTransport =
      options.connectTransport ?? ((code, services) => TrysteroTransport.connect(code, services));
    this.#generateCode = options.generateCode ?? generateRoomCode;
    this.#getLocationUrl = options.getLocationUrl ?? (() => window.location.href);
    this.#copyText = options.copyText ?? copyInvitation;

    const labels = this.#labels;
    const modes = element(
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
      () => this.#switchMode("solo"),
      holdemButtons.segment,
    );
    this.#p2p = this.#button(
      "mode-p2p",
      labels.p2pMode,
      () => this.#switchMode("p2p"),
      holdemButtons.segment,
    );
    modes.append(this.#solo, this.#p2p);
    this.#banner.setAttribute("role", "status");
    this.#alert.setAttribute("role", "alert");
    this.#status.setAttribute("role", "status");
    this.#details.append(
      element(
        "summary",
        "holdem-p2p-summary cursor-pointer font-semibold text-ink-muted",
        labels.diagnosticsTitle,
      ),
      this.#events,
    );

    this.#nickname.placeholder = labels.nicknamePlaceholder;
    this.#nickname.maxLength = 24;
    this.#code.placeholder = labels.roomCodePlaceholder;
    this.#code.value = options.initialRoomCode ?? "";
    this.#create = this.#button(
      "create-room",
      labels.createRoom,
      () => void this.#connect("host"),
      primaryButton,
    );
    this.#join = this.#button("join-room", labels.joinRoom, () => void this.#connect("guest"));
    const joinRow = element("div", roomRow);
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
      element("h2", roomTitle, labels.title),
      element("p", "holdem-p2p-subtitle text-ink-muted", labels.subtitle),
      field(labels.nickname, this.#nickname),
      this.#create,
      joinRow,
      element(
        "p",
        "holdem-p2p-notice rounded-sm bg-panel p-3 text-[0.8125rem] leading-[1.5] text-ink-muted",
        labels.trustNotice,
      ),
    );

    this.#invite.readOnly = true;
    this.#inviteField = field(labels.inviteUrl, this.#invite);
    const copy = () => void this.#copyLink();
    this.#copy = this.#button("copy-invite", labels.copyInvite, copy);
    this.#lobbyCopy = this.#button("lobby-copy", labels.copyInvite, copy);
    this.#inviteRow.append(this.#inviteField, this.#lobbyCopy);
    this.#add = this.#button("add-bot", labels.addBot, () => this.#host()?.addBot());
    this.#remove = this.#button("remove-bot", labels.removeBot, () => this.#host()?.removeBot());
    this.#start = this.#button(
      "start-match",
      labels.startMatch,
      () => this.#host()?.startMatch(),
      primaryButton,
    );
    this.#return = this.#button("return-lobby", labels.returnToLobby, () =>
      this.#host()?.returnToLobby(),
    );
    const leave = () => this.#leaveRoom();
    this.#leave = this.#button("leave-room", labels.leaveRoom, leave);
    const actions = element(
      "div",
      "holdem-p2p-actions flex flex-wrap items-center gap-2 *:flex-auto [@media(max-width:640px)]:gap-1.5 [@media(max-width:640px)]:*:basis-[45%] [@media(max-width:640px)]:*:px-2",
    );
    actions.append(
      this.#add,
      this.#remove,
      this.#start,
      this.#button("lobby-leave", labels.leaveRoom, leave),
    );
    this.#room.append(
      element("h2", roomTitle, labels.roomCode),
      this.#roomCode,
      this.#inviteRow,
      element("strong", "holdem-p2p-heading", labels.seatsHeading),
      this.#seats,
      actions,
    );
    this.#ended.append(
      element("h2", roomTitle, labels.title),
      this.#button("back-setup", labels.backToSetup, leave),
      this.#button("back-solo", labels.backToSolo, () => this.#switchMode("solo")),
    );

    this.#ui.getToolbarExtraSlot().replaceChildren(modes);
    this.#solo.setAttribute("aria-pressed", "true");
    this.#p2p.setAttribute("aria-pressed", "false");
    if (options.initialRoomCode !== null) {
      this.#switchMode("p2p");
    }
    this.#unsubscribe = this.#diagnostics.subscribe(() => {
      if (this.#mode === "p2p") {
        this.#refreshEvents();
      }
    });
  }

  /** Returns the current destination for table decisions. */
  getMode(): "solo" | "p2p" {
    return this.#mode;
  }

  /** Updates the current host's bot pacing and remembers it for future rooms. */
  setSpeed(speed: HoldemSpeed): void {
    this.#speed = speed;
    this.#host()?.setSpeed(speed);
  }

  /** Submits a decision to the current host or guest session. */
  submitAction(action: PlayerAction): boolean {
    return this.#session?.submitAction(action) ?? false;
  }

  /** Deals the next hand only when the local seat is the host. */
  nextHand(): boolean {
    return this.#host()?.nextHand() ?? false;
  }

  /** Cancels pending work and releases room resources without disposing the shared table. */
  dispose(): void {
    if (this.#lifetime.signal.aborted) {
      return;
    }
    this.#lifetime.abort();
    this.#unsubscribe();
    this.#reset();
    this.#ui.getToolbarExtraSlot().replaceChildren();
    this.#ui.getStageOverlaySlot().replaceChildren();
  }

  #host() {
    return this.#session instanceof HostMatchSession ? this.#session : undefined;
  }

  #button(id: string, title: string, click: () => void, classes = holdemButtons.secondary) {
    const button = element("button", `holdem-${id} ${classes}`, title, id);
    button.type = "button";
    button.addEventListener("click", click, { signal: this.#lifetime.signal });
    return button;
  }

  readonly #emit: HoldemObserver = (event) => {
    this.#diagnostics.record(event);
    this.#onEvent?.(event);
  };

  #notice(code: string, error: unknown) {
    this.#emit({
      type: "ui-notice",
      scope: "ui",
      timestamp: this.#now(),
      code,
      message: errorMessage(error),
    });
  }

  #refreshEvents() {
    const recent = this.#diagnostics.getRecent().slice(-8).reverse();
    this.#events.replaceChildren(
      ...recent.map((event) => element("li", "holdem-p2p-event", eventLine(event))),
    );
    if (recent.length === 0) {
      this.#events.append(element("li", "holdem-p2p-event", this.#labels.diagnosticsEmpty));
    }
  }

  #switchMode(mode: "solo" | "p2p") {
    if (this.#mode === mode) {
      return;
    }
    this.#ui.cancelPendingAudio();
    this.#mode = mode;
    this.#solo.setAttribute("aria-pressed", String(mode === "solo"));
    this.#p2p.setAttribute("aria-pressed", String(mode === "p2p"));
    if (mode === "solo") {
      this.#reset();
      this.#ui.getStageOverlaySlot().replaceChildren();
    } else {
      this.#showSetup();
    }
    this.#onModeChange(mode);
  }

  #reset() {
    this.#generation++;
    clearTimeout(this.#copyTimer);
    this.#setCopied(false);
    this.#bar.remove();
    const session = this.#session;
    this.#session = undefined;
    if (session) {
      void this.#close(session);
    }
  }

  async #close(resource: HostMatchSession | GuestMatchSession | P2pTransport) {
    try {
      if ("close" in resource) {
        await resource.close();
      } else {
        await resource.leave();
      }
    } catch (error) {
      this.#notice("close-failed", error);
    }
  }

  #leaveRoom() {
    if (this.#mode !== "p2p") {
      return;
    }
    this.#ui.cancelPendingAudio();
    this.#reset();
    this.#showSetup();
  }

  #showCard(card: HTMLElement, status: string, alert: string) {
    this.#status.textContent = status;
    this.#alert.textContent = alert;
    if (this.#details.parentElement !== card) {
      card.append(this.#status, this.#alert, this.#details);
    }
    const overlay = this.#ui.getStageOverlaySlot();
    if (card.parentElement !== overlay) {
      overlay.replaceChildren(card);
      this.#refreshEvents();
    }
  }

  #showSetup(alert = "", isConnecting = false) {
    this.#create.disabled = isConnecting;
    this.#join.disabled = isConnecting;
    this.#nickname.disabled = isConnecting;
    this.#code.disabled = isConnecting;
    if (isConnecting) {
      this.#bar.replaceChildren(this.#leave);
      this.#ui.getToolbarExtraSlot().append(this.#bar);
    } else {
      this.#bar.remove();
    }
    this.#showCard(this.#setup, isConnecting ? this.#labels.connecting : "", alert);
  }

  /** A late transport belongs to the attempt that opened it, even after a new room starts. */
  async #connect(role: "host" | "guest") {
    const generation = ++this.#generation;
    let transport: P2pTransport | undefined;
    try {
      const code = normalizeRoomCode(role === "host" ? this.#generateCode() : this.#code.value);
      if (code === null) {
        this.#showSetup(this.#labels.invalidRoomCode);
        return;
      }

      this.#showSetup("", true);
      this.#invite.value = buildRoomInviteUrl(this.#getLocationUrl(), code);
      const observers = { now: this.#now, onEvent: this.#emit };
      transport = await this.#connectTransport(code, observers);
      if (generation !== this.#generation) {
        await this.#close(transport);
        return;
      }

      const onUpdate = (snapshot: RoomSnapshot) => {
        if (generation === this.#generation) {
          this.#render(snapshot);
        }
      };
      const name = this.#nickname.value;
      const session =
        role === "host"
          ? new HostMatchSession({
              ...observers,
              transport,
              onUpdate,
              hostName: name,
              speed: this.#speed,
              botDelayMs: this.#botDelayMs,
              rng: this.#rng,
            })
          : new GuestMatchSession({ ...observers, transport, onUpdate, playerName: name });
      if (generation === this.#generation) {
        this.#session = session;
      } else {
        await this.#close(session);
      }
    } catch (error) {
      if (transport) {
        void this.#close(transport);
      }
      this.#notice("connect-failed", error);
      if (generation === this.#generation) {
        const code =
          typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
        this.#showSetup(warning(this.#labels, code));
      }
    }
  }

  #setCopied(isCopied: boolean) {
    const text = isCopied ? this.#labels.copied : this.#labels.copyInvite;
    this.#copy.textContent = text;
    this.#lobbyCopy.textContent = text;
  }

  async #copyLink() {
    const generation = this.#generation;
    try {
      await this.#copyText(this.#invite.value);
      if (generation === this.#generation) {
        clearTimeout(this.#copyTimer);
        this.#setCopied(true);
        this.#copyTimer = setTimeout(() => this.#setCopied(false), 1500);
      }
    } catch (error) {
      this.#notice("clipboard-fallback", error);
      if (generation === this.#generation) {
        this.#setCopied(false);
        if (this.#ui.getStageOverlaySlot().childElementCount === 0) {
          this.#bar.append(this.#inviteField);
        }
        this.#invite.focus();
        this.#invite.select();
      }
    }
  }

  /** A guest can retain its last table view after the host leaves. End play first. */
  #render(snapshot: RoomSnapshot) {
    const labels = this.#labels;
    const { view, legalActions, error, roomCode } = snapshot;
    const guest = "connectionState" in snapshot ? snapshot : null;
    const isHost = guest === null;
    const notice = guest?.notice?.code;
    if (guest?.connectionState === "host-disconnected" || guest?.connectionState === "rejected") {
      this.#ui.cancelPendingAudio();
      this.#bar.remove();
      const message =
        notice === "room-full"
          ? labels.roomFull
          : notice === "match-in-progress"
            ? labels.matchInProgress
            : labels.hostDisconnected;
      this.#showCard(this.#ended, "", message);
      return;
    }

    const alert = error ? warning(labels, error.code) : "";
    this.#badge.textContent = `${isHost ? labels.roleHost : labels.roleGuest} / ${roomCode}`;
    if (this.#bar.parentElement === null) {
      this.#ui.getToolbarExtraSlot().append(this.#bar);
    }
    const isPlaying = this.#details.parentElement === this.#bar;
    if (view === null || legalActions === null) {
      if (isPlaying) {
        this.#ui.cancelPendingAudio();
      }
      this.#renderLobby(snapshot, isHost, alert);
      return;
    }

    if (isPlaying === false) {
      this.#ui.getStageOverlaySlot().replaceChildren();
      this.#return.hidden = isHost === false;
      this.#bar.replaceChildren(
        this.#badge,
        this.#copy,
        this.#return,
        this.#leave,
        this.#details,
        this.#banner,
      );
    }
    const rejection =
      notice === "not-your-turn"
        ? labels.notYourTurnNotice
        : notice === "illegal-action"
          ? labels.actionRejectedNotice
          : "";
    const isWaiting = isHost === false && view.result !== null && view.matchWinnerId === null;
    this.#banner.textContent = [rejection, alert, isWaiting ? labels.waitingForNextHand : ""]
      .filter(Boolean)
      .join(" ");
    this.#ui.render(view, legalActions, {
      showSoloControls: false,
      forceNewHand: isPlaying === false,
      canAdvanceHand: isHost,
      canStartNewMatch: false,
      statusMessage: snapshot.statusMessage,
    });
  }

  #renderLobby(snapshot: RoomSnapshot, isHost: boolean, alert: string) {
    const labels = this.#labels;
    const { lobby, roomCode, selfPeerId } = snapshot;
    if (this.#details.parentElement !== this.#room) {
      this.#bar.replaceChildren(this.#badge, this.#copy, this.#leave);
    }
    if (this.#inviteField.parentElement !== this.#inviteRow) {
      this.#inviteRow.prepend(this.#inviteField);
    }
    this.#roomCode.textContent = roomCode;
    const seats = lobby?.seats ?? [];
    this.#seats.replaceChildren();
    for (const seat of seats) {
      const item = element(
        "li",
        "holdem-p2p-seat flex flex-wrap items-center gap-2 rounded-sm bg-panel px-2.5 py-1.5",
      );
      item.append(element("strong", "holdem-p2p-name flex-[1_1_6rem]", seat.name));
      if (seat.isHost) {
        item.append(element("span", seatTag, labels.roleHost));
      }
      if (seat.kind === "bot") {
        item.append(element("span", seatTag, labels.botBadge));
      }
      if (seat.id === selfPeerId) {
        item.append(element("span", seatTag, labels.youBadge));
      }
      this.#seats.append(item);
    }

    for (const control of [this.#add, this.#remove, this.#start]) {
      control.hidden = isHost === false;
    }
    this.#add.disabled = seats.length === lobby?.maxSeats;
    this.#remove.disabled = seats.every(({ kind }) => kind !== "bot");
    this.#start.disabled = seats.length < MIN_SEATS;
    const status = isHost
      ? this.#start.disabled
        ? labels.needMorePlayers
        : ""
      : lobby === null
        ? labels.searchingHost
        : labels.waitingForHost;
    this.#showCard(this.#room, status, alert);
  }
}
