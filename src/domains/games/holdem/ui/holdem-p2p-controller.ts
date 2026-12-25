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
import { getHoldemLabels, type HoldemLabels, type HoldemP2pLabels } from "./get-holdem-labels.ts";
import { HoldemRoomUi } from "./holdem-room-ui.ts";
import type { HoldemTableUi } from "./holdem-table-ui.ts";

/** 공유 테이블과 방 관련 서비스, 공개 이벤트 관찰자를 제공합니다. */
export interface HoldemP2pControllerOptions {
  /** 호출자가 테이블을 소유하고 수명을 관리합니다. */
  readonly ui: HoldemTableUi;
  /** 테이블과 방에 표시할 문구를 사용자 언어로 제공합니다. */
  readonly labels: HoldemLabels;
  /** 방에 연결하지 않고 방 코드를 미리 입력한 상태로 설정 화면을 엽니다. */
  readonly initialRoomCode: string | null;
  /** 호출자의 솔로 세션을 일시 중지하거나 재개합니다. */
  readonly onModeChange: (mode: "solo" | "p2p") => void;
  /**
   * 진단 패널에 표시할 방 이벤트를 보관합니다.
   *
   * @defaultValue 이 컨트롤러 전용으로 새로 생성한 진단 인스턴스입니다.
   */
  readonly diagnostics?: HoldemDiagnostics;
  /** 각 이벤트를 기록한 뒤에 해당 이벤트를 받습니다. */
  readonly onEvent?: HoldemObserver;
  /**
   * 방의 모든 구성 요소에 타임스탬프를 제공합니다.
   *
   * @defaultValue `Date.now`
   */
  readonly now?: () => number;
  /**
   * 호스트가 제어하는 봇의 초기 행동 속도를 설정합니다.
   *
   * @defaultValue `"normal"`
   */
  readonly speed?: HoldemSpeed;
  /** 속도 설정과 관계없이 봇의 행동 지연 시간을 밀리초 단위로 고정합니다. */
  readonly botDelayMs?: number;
  /**
   * 호스트가 카드를 나누고 봇이 행동을 결정할 때 쓸 난수를 제공합니다.
   *
   * @defaultValue `Math.random`
   */
  readonly rng?: () => number;
  /**
   * 방에 연결하고 컨트롤러나 해당 세션에 연결 종료를 맡깁니다.
   *
   * @defaultValue `TrysteroTransport.connect`
   */
  readonly connectTransport?: (
    roomCode: string,
    options: { readonly onEvent?: HoldemObserver; readonly now?: () => number },
  ) => Promise<P2pTransport>;
  /**
   * 호스트가 사용할 새 초대 코드를 생성합니다.
   *
   * @defaultValue `generateRoomCode`
   */
  readonly generateCode?: () => string;
  /**
   * 초대 링크의 기본 URL을 제공합니다.
   *
   * @defaultValue `() => window.location.href`
   */
  readonly getLocationUrl?: () => string;
  /**
   * 초대 링크를 클립보드에 복사하고, 실패하면 사용자가 직접 선택할 수 있도록 Promise를 거부합니다.
   *
   * @defaultValue `copyInvitation`이며, 내부에서 `navigator.clipboard.writeText`를 호출합니다.
   */
  readonly copyText?: (text: string) => Promise<void>;
}

type RoomSnapshot = HostSessionSnapshot | GuestSessionSnapshot;

/** 언어를 변경해도 연결 중인 방과 설정 화면의 오류를 유지합니다. */
type SetupState =
  | { readonly status: "idle" }
  | { readonly status: "connecting"; readonly roomCode: string }
  | { readonly status: "error"; readonly alert: "invalidRoomCode" | ReturnType<typeof warningKey> };

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/** 전송 오류의 세부 데이터를 보관하지 않고 사용자에게 표시할 경고 문구의 키를 반환합니다. */
function warningKey(code: unknown) {
  switch (code) {
    case "peer-connect-failed":
      return "peerConnectWarning";
    case "relay-failed":
      return "relayWarning";
    case "send-failed":
      return "sendWarning";
    default:
      return "connectFailed";
  }
}

/** 공개 식별자만 표시하고 메시지 본문과 테이블 데이터는 노출하지 않습니다. */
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

/** 초대 링크를 클립보드에 복사할 수 없으면 사용자가 직접 선택할 수 있도록 Promise를 거부합니다. */
async function copyInvitation(text: string) {
  if (navigator.clipboard === undefined) {
    throw new Error("Clipboard unavailable.");
  }
  await navigator.clipboard.writeText(text);
}

/** 연결 시도나 활성 세션을 한 번에 하나만 관리하며 방과 테이블 UI를 조율합니다. */
export class HoldemP2pController {
  readonly #table: HoldemTableUi;
  readonly #room: HoldemRoomUi;
  #labels: HoldemP2pLabels;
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
  #lastSnapshot: RoomSnapshot | undefined;
  #lastSetupState: SetupState = { status: "idle" };
  #generation = 0;
  #copyGeneration = 0;
  #copyTimer: ReturnType<typeof setTimeout> | undefined;

  /** 모드 전환 버튼을 배치하고 초대를 받으면 설정 화면을 엽니다. */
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
          onCopyInvite: () => void this.#copyInvite(),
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

  /** 테이블에서 선택한 행동을 처리할 현재 모드를 반환합니다. */
  getMode(): "solo" | "p2p" {
    return this.#mode;
  }

  /** 연결 시도와 현재 세션을 유지하면서 초대 링크와 방 안내를 새 언어로 갱신합니다. */
  setLocale(locale: string): void {
    if (this.#isDisposed) {
      return;
    }

    this.#labels = getHoldemLabels(locale).p2p;
    this.#room.setLocale(this.#labels);
    if (this.#session && this.#lastSnapshot) {
      this.#updateInviteUrl(this.#lastSnapshot.roomCode);
      this.#render(this.#lastSnapshot, locale);
    } else if (this.#mode === "p2p") {
      this.#showSetup(this.#lastSetupState);
    }
  }

  /** 현재 호스트가 제어하는 봇의 행동 속도를 변경하고 다음 방에서도 이 설정을 유지합니다. */
  setSpeed(speed: HoldemSpeed): void {
    this.#speed = speed;
    this.#host()?.setSpeed(speed);
  }

  /** 선택한 행동을 현재 호스트 또는 게스트 세션에 전달합니다. */
  submitAction(action: PlayerAction): boolean {
    return this.#session?.submitAction(action) ?? false;
  }

  /** 로컬 플레이어가 호스트일 때만 다음 핸드의 카드를 나눕니다. */
  nextHand(): boolean {
    return this.#host()?.nextHand() ?? false;
  }

  /** 경기 종료 후 참가자가 충분히 남아 있으면 호스트가 재경기를 시작합니다. */
  rematch(): boolean {
    return this.#host()?.rematch() ?? false;
  }

  /** 로컬 플레이어가 호스트일 때만 방을 로비로 되돌립니다. */
  returnToLobby(): boolean {
    return this.#host()?.returnToLobby() ?? false;
  }

  /** 대기 중인 작업을 취소하고 방 리소스를 해제하되 공유 테이블은 유지합니다. */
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

  /** 같은 모드를 다시 선택하면 무시하고 솔로 플레이를 재개하기 전에 대기 중인 방 작업을 취소합니다. */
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
      this.#showSetup();
      this.#refreshEvents();
    }
    this.#onModeChange(mode);
  }

  /** 세션을 닫기 전에 진행 중인 연결 시도와 클립보드 요청을 무효화합니다. */
  #reset() {
    this.#generation++;
    this.#clearCopyFeedback();
    const session = this.#session;
    this.#session = undefined;
    this.#lastSnapshot = undefined;
    if (session) {
      void this.#close(session);
    }
  }

  /** 연결 시도를 이미 취소했더라도 정리 중 발생한 오류를 보고합니다. */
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
    this.#showSetup();
  }

  /** 연결을 다시 시도하지 않고 현재 주소와 언어로 설정 화면을 표시합니다. */
  #showSetup(state: SetupState = { status: "idle" }) {
    this.#lastSetupState = state;
    if (state.status === "connecting") {
      this.#updateInviteUrl(state.roomCode);
    }
    this.#room.showSetup({
      isConnecting: state.status === "connecting",
      alert: state.status === "error" ? this.#labels[state.alert] : "",
    });
  }

  /** 세션을 열 때 이전 시도의 연결을 닫고 현재 시도에서 발생한 오류만 표시합니다. */
  async #connect(role: "host" | "guest") {
    const generation = ++this.#generation;
    let transport: P2pTransport | undefined;
    try {
      const code = normalizeRoomCode(
        role === "host" ? this.#generateCode() : this.#room.getRoomCodeInput(),
      );
      if (code === null) {
        this.#showSetup({ status: "error", alert: "invalidRoomCode" });
        return;
      }

      this.#showSetup({ status: "connecting", roomCode: code });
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
        this.#showSetup({ status: "error", alert: warningKey(code) });
      }
    }
  }

  /** 초대 링크가 바뀌면 이전 링크의 복사 결과를 무효화합니다. */
  #updateInviteUrl(roomCode: string) {
    const inviteUrl = buildRoomInviteUrl(this.#getLocationUrl(), roomCode);
    if (inviteUrl !== this.#room.getInviteUrl()) {
      this.#room.setInviteUrl(inviteUrl);
      this.#clearCopyFeedback();
    }
  }

  /** 복사 표시를 지우고 같은 URL로 돌아와도 이전 요청의 결과가 반영되지 않게 합니다. */
  #clearCopyFeedback() {
    this.#copyGeneration += 1;
    clearTimeout(this.#copyTimer);
    this.#copyTimer = undefined;
    this.#room.setCopied(false);
  }

  /** 복사를 요청한 방과 초대 링크가 유지된 경우에만 성공을 알리거나 실패 시 링크를 선택합니다. */
  async #copyInvite() {
    const generation = this.#generation;
    const copyGeneration = this.#copyGeneration;
    const inviteUrl = this.#room.getInviteUrl();
    const isCurrentInvite = () =>
      generation === this.#generation &&
      copyGeneration === this.#copyGeneration &&
      this.#room.getInviteUrl() === inviteUrl;

    try {
      await this.#copyText(inviteUrl);
      if (isCurrentInvite()) {
        clearTimeout(this.#copyTimer);
        this.#room.setCopied(true);
        this.#copyTimer = setTimeout(() => {
          if (copyGeneration === this.#copyGeneration) {
            this.#copyTimer = undefined;
            this.#room.setCopied(false);
          }
        }, 1500);
      }
    } catch (error) {
      this.#notice("clipboard-fallback", error);
      if (isCurrentInvite()) {
        this.#room.setCopied(false);
        this.#room.selectInviteInput();
      }
    }
  }

  /** 방 상태에 맞는 화면을 갱신하고 언어만 바뀐 경기에서는 테이블의 입력과 도움말을 유지합니다. */
  #render(snapshot: RoomSnapshot, locale?: string) {
    this.#lastSnapshot = snapshot;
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

    const alert = error ? labels[warningKey(error.code)] : "";
    const isOverlayPreviouslyOpen = this.#room.isOverlayOpen();
    if (view === null || legalActions === null) {
      if (!isOverlayPreviouslyOpen) {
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
    this.#room.showLiveBar({ roomCode, isHost, notice: liveNotice });
    if (locale !== undefined) {
      this.#table.setLocale(locale, { waitingMessage });
      return;
    }

    const canRematch = isHost && (snapshot.lobby?.seats.length ?? 0) >= MIN_SEATS;
    this.#table.render(view, legalActions, {
      isSoloControlsVisible: false,
      isNewHandForced: isOverlayPreviouslyOpen,
      canAdvanceHand: isHost,
      canStartNewMatch: false,
      canRematch,
      canReturnToLobby: isHost,
      waitingMessage,
      statusMessage: snapshot.statusMessage,
    });
  }

  /** 게스트가 호스트를 찾기 전에도 로비 상태와 가능한 행동을 결정합니다. */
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
