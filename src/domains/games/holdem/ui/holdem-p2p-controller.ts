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
import { HoldemRoomUi } from "./holdem-room-ui.ts";
import type { HoldemTableUi } from "./holdem-table-ui.ts";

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

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/** Maps transport failures to localized warnings without exposing their payloads. */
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

/** Rejects when the clipboard cannot accept the invitation so it can be selected manually. */
async function copyInvitation(text: string) {
  if (navigator.clipboard === undefined) {
    throw new Error("Clipboard unavailable.");
  }
  await navigator.clipboard.writeText(text);
}

/** Coordinates the room and table UIs with one pending connection or active session. */
export class HoldemP2pController {
  readonly #table: HoldemTableUi;
  readonly #room: HoldemRoomUi;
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
  #isDisposed = false;
  #mode: "solo" | "p2p" = "solo";
  #session: HostMatchSession | GuestMatchSession | undefined;
  #generation = 0;
  #copyTimer: ReturnType<typeof setTimeout> | undefined;

  /** Installs the mode switch and opens setup for an invitation. */
  constructor(options: HoldemP2pControllerOptions) {
    this.#table = options.ui;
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

    this.#room = new HoldemRoomUi(
      {
        toolbarExtra: this.#table.getToolbarExtraSlot(),
        stageOverlay: this.#table.getStageOverlaySlot(),
      },
      {
        labels: this.#labels,
        initialRoomCode: options.initialRoomCode,
        callbacks: {
          onSwitchMode: (mode) => this.#switchMode(mode),
          onCreateRoom: () => void this.#connect("host"),
          onJoinRoom: () => void this.#connect("guest"),
          onAddBot: () => this.#host()?.addBot(),
          onRemoveBot: () => this.#host()?.removeBot(),
          onStartMatch: () => this.#host()?.startMatch(),
          onReturnToLobby: () => this.returnToLobby(),
          onLeaveRoom: () => this.#leaveRoom(),
          onCopyInvite: () => void this.#copyLink(),
        },
      },
    );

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

  /** Starts a rematch for the host when enough seats remain after the match. */
  rematch(): boolean {
    return this.#host()?.rematch() ?? false;
  }

  /** Returns the room to the lobby only when the local seat is the host. */
  returnToLobby(): boolean {
    return this.#host()?.returnToLobby() ?? false;
  }

  /** Cancels pending work and releases room resources without disposing the shared table. */
  dispose(): void {
    if (this.#isDisposed) {
      return;
    }
    this.#isDisposed = true;
    this.#unsubscribe();
    this.#reset();
    this.#room.dispose();
  }

  #host() {
    return this.#session instanceof HostMatchSession ? this.#session : undefined;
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
    this.#room.renderDiagnostics(recent.map(eventLine));
  }

  /** Ignores repeated selections and cancels pending room work before resuming solo play. */
  #switchMode(mode: "solo" | "p2p") {
    if (this.#mode === mode) {
      return;
    }
    this.#table.cancelPendingAudio();
    this.#mode = mode;
    this.#room.setMode(mode);
    if (mode === "solo") {
      this.#reset();
    } else {
      this.#room.showSetup();
      this.#refreshEvents();
    }
    this.#onModeChange(mode);
  }

  /** Invalidates outstanding connections and clipboard requests before closing the session. */
  #reset() {
    this.#generation++;
    clearTimeout(this.#copyTimer);
    const session = this.#session;
    this.#session = undefined;
    if (session) {
      void this.#close(session);
    }
  }

  /** Reports cleanup failures even when the attempt has already been cancelled. */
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
    this.#table.cancelPendingAudio();
    this.#reset();
    this.#room.clearSessionUi();
    this.#room.showSetup();
  }

  /** Opens a session, closing stale connections and showing only the current attempt's errors. */
  async #connect(role: "host" | "guest") {
    const generation = ++this.#generation;
    let transport: P2pTransport | undefined;
    try {
      const code = normalizeRoomCode(
        role === "host" ? this.#generateCode() : this.#room.getRoomCodeInput(),
      );
      if (code === null) {
        this.#room.showSetup({ alert: this.#labels.invalidRoomCode });
        return;
      }

      this.#room.showSetup({ isConnecting: true });
      this.#room.setInviteUrl(buildRoomInviteUrl(this.#getLocationUrl(), code));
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
      const name = this.#room.getNickname();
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
        this.#room.showSetup({ alert: warning(this.#labels, code) });
      }
    }
  }

  /** Confirms a copy or selects the link on failure while the request's room is current. */
  async #copyLink() {
    const generation = this.#generation;
    try {
      await this.#copyText(this.#room.getInviteUrl());
      if (generation === this.#generation) {
        clearTimeout(this.#copyTimer);
        this.#room.setCopied(true);
        this.#copyTimer = setTimeout(() => this.#room.setCopied(false), 1500);
      }
    } catch (error) {
      this.#notice("clipboard-fallback", error);
      if (generation === this.#generation) {
        this.#room.setCopied(false);
        this.#room.selectInviteInput();
      }
    }
  }

  /** Updates the lobby or table unless rejection or host loss invalidates the last view. */
  #render(snapshot: RoomSnapshot) {
    const labels = this.#labels;
    const { view, legalActions, error, roomCode } = snapshot;
    const guest = "connectionState" in snapshot ? snapshot : null;
    const isHost = guest === null;
    const notice = guest?.notice?.code;
    if (guest?.connectionState === "host-disconnected" || guest?.connectionState === "rejected") {
      this.#table.cancelPendingAudio();
      const message =
        notice === "room-full"
          ? labels.roomFull
          : notice === "match-in-progress"
            ? labels.matchInProgress
            : labels.hostDisconnected;
      this.#room.showEnded("", message);
      return;
    }

    const alert = error ? warning(labels, error.code) : "";
    const wasOverlayOpen = this.#room.isOverlayOpen();
    if (view === null || legalActions === null) {
      if (!wasOverlayOpen) {
        this.#table.cancelPendingAudio();
      }
      this.#renderLobby(snapshot, isHost, alert);
      return;
    }

    const rejection =
      notice === "not-your-turn"
        ? labels.notYourTurnNotice
        : notice === "illegal-action"
          ? labels.actionRejectedNotice
          : "";
    const isWaitingNextHand =
      isHost === false && view.result !== null && view.matchWinnerId === null;
    const isWaitingRematch =
      isHost === false && view.result !== null && view.matchWinnerId !== null;
    const waitingMessage = isWaitingNextHand
      ? labels.waitingForNextHand
      : isWaitingRematch
        ? labels.waitingForRematch
        : null;
    const liveNotice = [rejection, alert, waitingMessage ?? ""].filter(Boolean).join(" ");
    const canRematch = isHost && (snapshot.lobby?.seats.length ?? 0) >= MIN_SEATS;
    this.#room.showLiveBar({ roomCode, isHost, notice: liveNotice });
    this.#table.render(view, legalActions, {
      showSoloControls: false,
      forceNewHand: wasOverlayOpen,
      canAdvanceHand: isHost,
      canStartNewMatch: false,
      canRematch,
      canReturnToLobby: isHost,
      waitingMessage,
      statusMessage: snapshot.statusMessage,
    });
  }

  /** Derives lobby actions and status even before a guest finds the host. */
  #renderLobby(snapshot: RoomSnapshot, isHost: boolean, alert: string) {
    const labels = this.#labels;
    const { lobby, roomCode, selfPeerId } = snapshot;
    const seats = lobby?.seats ?? [];
    const canStartMatch = seats.length >= MIN_SEATS;
    const status = isHost
      ? canStartMatch
        ? ""
        : labels.needMorePlayers
      : lobby === null
        ? labels.searchingHost
        : labels.waitingForHost;
    this.#room.showRoom({
      roomCode,
      inviteUrl: this.#room.getInviteUrl(),
      isHost,
      seats,
      selfPeerId,
      canAddBot: seats.length !== lobby?.maxSeats,
      canRemoveBot: seats.some(({ kind }) => kind === "bot"),
      canStartMatch,
      status,
      alert,
    });
  }
}
