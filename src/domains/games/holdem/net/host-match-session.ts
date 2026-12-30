// cspell:words holdem preflop
import { MAX_SEATS, MIN_SEATS } from "../constants/holdem.ts";
import { DEFAULT_HOLDEM_SPEED } from "../constants/pacing.ts";
import type { HoldemSpeed } from "../constants/pacing.ts";
import { applyAction } from "../engine/apply-action.ts";
import { createMatch } from "../engine/create-match.ts";
import { decideBotAction } from "../engine/decide-bot-action.ts";
import { forfeitSeat } from "../engine/forfeit-seat.ts";
import { getLegalActions } from "../engine/get-legal-actions.ts";
import { projectTableView } from "../engine/project-table-view.ts";
import { resolveBotDelay } from "../engine/resolve-bot-delay.ts";
import { startNextHand } from "../engine/start-next-hand.ts";
import type {
  GameState,
  LegalActions,
  MatchConfig,
  PlayerAction,
  SeatTableView,
} from "../types/game.ts";
import type { HoldemEvent, HoldemObserver } from "../types/observability.ts";
import type { HostToClientMessage, LobbySeatInfo, LobbySnapshot } from "../types/p2p-protocol.ts";
import type { P2pTableStatus } from "../types/p2p-table-status.ts";
import type { P2pTransport, P2pTransportError } from "../types/p2p-transport.ts";
import { disposeAll } from "./dispose-all.ts";
import { parseClientToHostMessage } from "./parse-client-to-host-message.ts";
import { sanitizeDisplayName } from "./sanitize-display-name.ts";
import { serializeP2pMessage } from "./serialize-p2p-message.ts";

/** 방 참가자 목록, 호스트 좌석에서 보이는 테이블 정보, 로컬 연결 상태를 담습니다. */
export interface HostSessionSnapshot {
  readonly roomCode: string;
  readonly selfPeerId: string;
  readonly lobby: LobbySnapshot;
  readonly view: SeatTableView | null;
  readonly legalActions: LegalActions | null;
  readonly statusMessage: string | null;
  /** UI가 현재 언어로 표시할 구조화된 테이블 상태입니다. */
  readonly tableStatus: P2pTableStatus | null;
  readonly error: P2pTransportError | null;
}

/** 호스트 연결과 관찰자를 지정하고 필요에 따라 게임 설정을 제공합니다. */
export interface HostSessionOptions {
  /** 세션이 종료되면 이 연결을 통해 방에서 나갑니다. */
  readonly transport: P2pTransport;
  readonly hostName: string;
  /** 초기 스냅샷과 이후 호스트에게 보이는 변경 사항을 받습니다. */
  readonly onUpdate: (snapshot: HostSessionSnapshot) => void;
  /** 카드와 전송 오류 원인을 제외한 공개 진단 정보를 받습니다. */
  readonly onEvent?: HoldemObserver;
  /**
   * 이벤트 발생 시각을 밀리초 단위로 반환합니다.
   *
   * @defaultValue `Date.now`
   */
  readonly now?: () => number;
  readonly config?: Partial<MatchConfig>;
  /**
   * 호스트가 제어하는 봇의 초기 진행 속도를 지정합니다.
   *
   * @defaultValue `"normal"`
   */
  readonly speed?: HoldemSpeed;
  /** 모든 봇 차례에 진행 속도 설정보다 우선해 적용할 고정 대기 시간을 밀리초 단위로 지정합니다. */
  readonly botDelayMs?: number;
  /**
   * 카드 분배, 진행 속도 조절, 봇의 액션 선택에 쓰는 난수를 생성합니다.
   *
   * @defaultValue `Math.random`
   */
  readonly rng?: () => number;
}

function isGuest(seat: LobbySeatInfo) {
  return seat.kind === "human" && seat.isHost === false;
}

/** 구버전 피어가 표시할 영어 퇴장 안내 문구를 만듭니다. */
function formatLegacyTableStatus(status: P2pTableStatus | null): string | null {
  return status === null ? null : `${status.seatName} left the table.`;
}

/** 게임 상태를 최종적으로 결정하고 연결된 각 게스트에게 해당 좌석에서 볼 수 있는 정보만 보냅니다. */
export class HostMatchSession {
  readonly #transport: P2pTransport;
  readonly #onUpdate: HostSessionOptions["onUpdate"];
  readonly #onEvent: HoldemObserver | undefined;
  readonly #now: () => number;
  readonly #config: Partial<MatchConfig> | undefined;
  readonly #botDelayMs: number | undefined;
  readonly #rng: () => number;
  readonly #unsubscribes: (() => void)[] = [];
  readonly #pendingSends = new Set<Promise<unknown>>();
  #seats: readonly LobbySeatInfo[];
  #speed: HoldemSpeed;
  #state: GameState | null = null;
  #actionSeq = 0;
  #isInitialized = false;
  #tableStatus: P2pTableStatus | null = null;
  #error: P2pTransportError | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #hasPendingStreetBeat = false;
  #closing: Promise<void> | undefined;

  /**
   * 이미 방에 있는 피어의 입장을 승인한 뒤 연결의 소유권을 넘겨받습니다.
   *
   * @throws 초기화와 롤백이 모두 실패하면 `AggregateError`를 동기적으로 던집니다.
   */
  constructor(options: HostSessionOptions) {
    const { transport, hostName, onUpdate, onEvent, now, config, speed, botDelayMs, rng } = options;
    this.#transport = transport;
    this.#onUpdate = onUpdate;
    this.#onEvent = onEvent;
    this.#now = now ?? Date.now;
    this.#config = config;
    this.#speed = speed ?? DEFAULT_HOLDEM_SPEED;
    this.#botDelayMs = botDelayMs;
    this.#rng = rng ?? Math.random;
    this.#seats = [
      {
        id: transport.selfPeerId,
        name: sanitizeDisplayName(hostName, "Host"),
        kind: "human",
        isHost: true,
      },
    ];

    try {
      this.#unsubscribes.push(transport.onError((error) => this.#reportError(error)));
      this.#unsubscribes.push(transport.onPeerLeave((id) => this.#leave(id)));
      this.#unsubscribes.push(transport.onMessage((raw, id) => this.#receive(raw, id)));
      this.#onUpdate(this.getSnapshot());
      this.#unsubscribes.push(transport.onPeerJoin((id) => this.#join(id)));
      this.#isInitialized = true;
    } catch (error) {
      this.#closing = Promise.resolve();
      const errors = disposeAll(this.#unsubscribes, [error]);
      this.#unsubscribes.length = 0;
      if (errors.length > 1) {
        throw new AggregateError(errors, "Failed to initialize host match session.");
      }
      throw error;
    }
  }

  /** 덱을 노출하지 않고 현재 로비와 호스트 좌석에서 보이는 테이블 정보를 반환합니다. */
  getSnapshot(): HostSessionSnapshot {
    const { roomCode, selfPeerId } = this.#transport;
    const state = this.#state;
    return {
      roomCode,
      selfPeerId,
      lobby: {
        roomCode,
        hostPeerId: selfPeerId,
        status: state === null ? "waiting" : "playing",
        maxSeats: MAX_SEATS,
        seats: this.#seats,
      },
      view: state && projectTableView(state, selfPeerId),
      legalActions: state && getLegalActions(state, selfPeerId),
      statusMessage: formatLegacyTableStatus(this.#tableStatus),
      tableStatus: this.#tableStatus,
      error: this.#error,
    };
  }

  /** 로비에서 대기하는 동안 호스트의 표시 이름을 변경합니다. */
  setHostName(name: string): boolean {
    if (this.#closing || this.#state) {
      return false;
    }
    this.#seats = this.#seats.map((seat) =>
      seat.isHost ? { ...seat, name: sanitizeDisplayName(name, "Host") } : seat,
    );
    this.#publishLobby();
    return true;
  }

  /** 테이블 정보를 다시 보내지 않고 대기 중인 봇의 타이머를 새 속도에 맞춰 다시 시작합니다. */
  setSpeed(speed: HoldemSpeed): void {
    if (this.#closing || this.#speed === speed) {
      return;
    }

    this.#speed = speed;
    if (this.#timer !== undefined && this.#state) {
      this.#cancelTimer();
      this.#scheduleBot(this.#state);
    }
  }

  /** 경기 시작 전에 빈자리가 있으면 사용하지 않는 좌석 ID로 봇을 추가합니다. */
  addBot(): boolean {
    if (this.#closing || this.#state || this.#seats.length >= MAX_SEATS) {
      return false;
    }

    let index = 1;
    while (this.#seats.some(({ id }) => id === `bot-${index}`)) {
      index++;
    }
    this.#seats = [
      ...this.#seats,
      { id: `bot-${index}`, name: `Bot ${index}`, kind: "bot", isHost: false },
    ];
    this.#publishLobby();
    return true;
  }

  /** 대기 중인 로비에서 지정한 봇을 제거하고, 지정하지 않으면 마지막 봇을 제거합니다. */
  removeBot(botId?: string): boolean {
    if (this.#closing || this.#state) {
      return false;
    }
    const bot = this.#seats.findLast(
      ({ kind, id }) => kind === "bot" && (botId === undefined || id === botId),
    );
    if (bot === undefined) {
      return false;
    }
    this.#seats = this.#seats.filter((seat) => seat !== bot);
    this.#publishLobby();
    return true;
  }

  /** 로비에 최소 인원이 모이면 첫 핸드의 카드를 나눕니다. */
  startMatch(): boolean {
    if (this.#closing || this.#state || this.#seats.length < MIN_SEATS) {
      return false;
    }

    return this.#beginMatch();
  }

  /** 경기가 끝나고 연결된 인원이 최소 인원 이상일 때만 칩을 초기화하고 첫 핸드의 카드를 나눕니다. */
  rematch(): boolean {
    if (
      this.#closing ||
      this.#state === null ||
      this.#state.matchWinnerId === null ||
      this.#seats.length < MIN_SEATS
    ) {
      return false;
    }

    return this.#beginMatch();
  }

  /** 같은 방에서는 새 경기를 시작해도 액션 순번을 계속 증가시킵니다. */
  #beginMatch() {
    this.#cancelTimer();
    const state = createMatch(this.#seats, this.#config, this.#rng);
    this.#state = state;
    this.#actionSeq++;
    this.#hasPendingStreetBeat = false;
    this.#tableStatus = null;
    this.#emit({
      ...this.#context(),
      type: "match-started",
      handNumber: state.handNumber,
      seatCount: state.seats.length,
    });
    this.#publishTable(state);
    return true;
  }

  /** 현재 핸드에서 호스트의 액션을 수락했는지 반환합니다. */
  submitAction(action: PlayerAction): boolean {
    if (this.#closing || this.#state === null) {
      return false;
    }
    return this.#act(
      this.#transport.selfPeerId,
      this.#state.handNumber,
      this.#actionSeq,
      action,
      "host",
    );
  }

  /** 정산 후 경기 우승자가 아직 정해지지 않았으면 다음 핸드의 카드를 나눕니다. */
  nextHand(): boolean {
    const state = this.#state;
    if (this.#closing || state === null || state.result === null || state.matchWinnerId !== null) {
      return false;
    }
    this.#state = startNextHand(state, this.#rng);
    this.#actionSeq++;
    this.#hasPendingStreetBeat = false;
    this.#tableStatus = null;
    this.#publishTable(this.#state);
    return true;
  }

  /** 경기를 끝내고 로비에는 연결된 플레이어와 봇만 남깁니다. */
  returnToLobby(): boolean {
    if (this.#closing || this.#state === null) {
      return false;
    }
    this.#cancelTimer();
    this.#state = null;
    this.#hasPendingStreetBeat = false;
    this.#tableStatus = null;
    this.#publishLobby();
    return true;
  }

  /**
   * 입력을 즉시 차단하고 진행 중인 전송이 모두 끝나면 종료 알림을 보낸 뒤 연결을 종료합니다.
   *
   * @returns 모든 호출자가 공유하는 종료 작업의 Promise입니다.
   *
   * @throws 정리 단계 하나만 실패하면 원래 오류로 Promise를 거부합니다.
   * @throws 여러 단계가 실패하면 모든 오류를 발생 순서대로 담은 `AggregateError`로 Promise를 거부합니다.
   */
  close(): Promise<void> {
    if (this.#closing === undefined) {
      const errors: unknown[] = [];
      this.#closing = Promise.resolve().then(() => this.#finishClose(errors));
      this.#cancelTimer();
      disposeAll(this.#unsubscribes, errors);
      this.#unsubscribes.length = 0;
    }
    return this.#closing;
  }

  #context(): { scope: "host"; roomCode: string; timestamp: number } {
    return { scope: "host", roomCode: this.#transport.roomCode, timestamp: this.#now() };
  }

  /** 관찰자에게 이벤트를 전달하지 못하면 초기화와 종료 시에만 오류를 전파합니다. */
  #emit(event: HoldemEvent) {
    try {
      this.#onEvent?.(event);
    } catch (error) {
      if (!this.#isInitialized) {
        throw error;
      }
    }
  }

  #guest(peerId: string) {
    return this.#seats.find((seat) => seat.id === peerId && isGuest(seat));
  }

  /** 비공개 메시지 전송 실패를 통보받아도 오류 원인은 호스트 쪽에만 보관합니다. */
  #reportError(error: P2pTransportError) {
    this.#error = error;
    const { code, message, peerId } = error;
    this.#emit({
      ...this.#context(),
      type: "transport-error",
      code,
      message,
      ...(peerId === undefined ? {} : { peerId }),
    });
    this.#onUpdate(this.getSnapshot());
  }

  /** 피어 참여 알림과 해당 피어의 `hello` 메시지를 도착 순서에 관계없이 처리합니다. */
  #join(peerId: string, name?: string) {
    const seat = this.#seats.find(({ id }) => id === peerId);
    if (seat && isGuest(seat)) {
      if (name === undefined) {
        return;
      }
      if (this.#state) {
        this.#sendTable(this.#state, peerId);
        return;
      }
      this.#seats = this.#seats.map((item) => (item === seat ? { ...seat, name } : item));
    } else {
      if (this.#state || seat || this.#seats.length >= MAX_SEATS) {
        const code = this.#state ? "match-in-progress" : "room-full";
        const reason = this.#state ? "A match is already in progress." : "The room is full.";
        this.#emit({ ...this.#context(), type: "peer-rejected", peerId, code, reason });
        void this.#send(peerId, { type: "notice", code, message: reason });
        return;
      }
      this.#seats = [
        ...this.#seats,
        { id: peerId, name: name ?? "Guest", kind: "human", isHost: false },
      ];
      this.#emit({ ...this.#context(), type: "peer-joined", peerId });
    }
    this.#publishLobby();
  }

  /** 떠난 피어를 전송 대상에서 즉시 제외하고 기권으로 잃은 칩은 현재 핸드에 남겨 둡니다. */
  #leave(peerId: string) {
    const seat = this.#guest(peerId);
    if (seat === undefined) {
      return;
    }
    this.#seats = this.#seats.filter((item) => item !== seat);
    const previous = this.#state;
    const state = previous && forfeitSeat(previous, peerId);
    this.#state = state;
    if (state !== previous) {
      this.#actionSeq++;
    }
    if (state) {
      this.#tableStatus = { code: "seat-left", seatName: seat.name };
    }

    this.#emit({ ...this.#context(), type: "peer-left", peerId });
    if (previous === null || state === null) {
      this.#publishLobby();
      return;
    }

    if (state.log.length > previous.log.length) {
      this.#emit({
        ...this.#context(),
        type: "seat-forfeited",
        seatId: peerId,
        handNumber: state.handNumber,
      });
    }
    this.#publishTable(state, previous);
  }

  #receive(raw: string, peerId: string) {
    const message = parseClientToHostMessage(raw);
    if (message === null) {
      this.#emit({
        ...this.#context(),
        type: "message-dropped",
        peerId,
        reason: "Malformed client message.",
      });
    } else if (message.type === "hello") {
      this.#join(peerId, message.name);
    } else {
      this.#act(peerId, message.handNumber, message.actionSeq, message.action, "guest");
    }
  }

  /** 발신자와 현재 차례가 맞는지 확인한 뒤 액션 허용 여부는 엔진에 맡깁니다. */
  #act(
    seatId: string,
    handNumber: number,
    actionSeq: number,
    action: PlayerAction,
    source: "host" | "guest" | "bot",
  ) {
    const state = this.#state;
    const reject = (code: "not-your-turn" | "illegal-action", reason: string) => {
      this.#emit({
        ...this.#context(),
        type: "action-rejected",
        handNumber,
        seatId,
        code,
        reason,
      });
      if (source === "guest") {
        void this.#send(seatId, { type: "notice", code, message: reason });
      }
      return false;
    };

    if (
      state === null ||
      state.handNumber !== handNumber ||
      actionSeq !== this.#actionSeq ||
      state.actingSeatId !== seatId ||
      (source === "guest" && this.#guest(seatId) === undefined)
    ) {
      return reject("not-your-turn", "It is not your turn in this hand.");
    }

    let next: GameState;
    try {
      next = applyAction(state, action, seatId);
    } catch (error) {
      return reject("illegal-action", error instanceof Error ? error.message : String(error));
    }
    this.#state = next;
    this.#actionSeq++;
    this.#tableStatus = null;
    const actionType = next.log.at(-1)?.action.type;
    if (actionType !== undefined) {
      this.#emit({
        ...this.#context(),
        type: source === "bot" ? "bot-acted" : "action-applied",
        handNumber,
        seatId,
        actionType,
      });
    }
    this.#publishTable(next, state);
    return true;
  }

  /** 다음 피어에게 보내기 전에 동기 응답으로 로비 정보가 바뀔 수 있습니다. */
  #publishLobby() {
    if (this.#closing || this.#state) {
      return;
    }
    const seats = this.#seats;
    const snapshot = this.getSnapshot();
    this.#onUpdate(snapshot);
    for (const seat of seats) {
      if (this.#closing || seats !== this.#seats || this.#state !== null) {
        return;
      }
      if (isGuest(seat)) {
        void this.#send(seat.id, { type: "lobby", lobby: snapshot.lobby });
      }
    }
  }

  /** 블라인드나 참가자 이탈로 끝난 핸드도 포함해 핸드마다 정산 결과를 한 번만 알립니다. */
  #publishTable(state: GameState, previous?: GameState) {
    const seats = this.#seats;
    const { result, handNumber } = state;
    if (result && result !== previous?.result) {
      this.#emit({
        ...this.#context(),
        type: "hand-settled",
        handNumber,
        reason: result.reason,
        potAwarded: result.potAwarded,
        winners: [...result.winners],
      });
    }
    if (this.#closing || state !== this.#state) {
      return;
    }

    this.#cancelTimer();
    this.#hasPendingStreetBeat =
      previous !== undefined && previous.street !== state.street && state.street !== "preflop";
    this.#onUpdate(this.getSnapshot());
    for (const seat of seats) {
      if (this.#closing || seats !== this.#seats || state !== this.#state) {
        return;
      }
      if (isGuest(seat)) {
        this.#sendTable(state, seat.id);
      }
    }

    if (this.#closing === undefined && state === this.#state && seats === this.#seats) {
      this.#scheduleBot(state);
    }
  }

  /** 다음 단계로 넘어가며 새 공용 카드가 공개될 때만 카드를 살펴볼 시간을 추가합니다. */
  #scheduleBot(state: GameState) {
    const bot = this.#seats.find(({ id, kind }) => id === state.actingSeatId && kind === "bot");
    if (bot === undefined) {
      return;
    }

    const legalActions = getLegalActions(state, bot.id);
    const delayMs = resolveBotDelay({
      state,
      legalActions,
      speed: this.#speed,
      isNewStreet: this.#hasPendingStreetBeat,
      explicitDelayMs: this.#botDelayMs,
      rng: this.#rng,
    });
    const actionSeq = this.#actionSeq;
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      const action = decideBotAction(projectTableView(state, bot.id), legalActions, this.#rng);
      this.#act(bot.id, state.handNumber, actionSeq, action, "bot");
    }, delayMs);
  }

  /** 전송할 때마다 받는 좌석을 기준으로 보이는 카드와 액션 제한을 다시 계산합니다. */
  #sendTable(state: GameState, guestId: string) {
    void this.#send(guestId, {
      type: "table-state",
      actionSeq: this.#actionSeq,
      view: projectTableView(state, guestId),
      legalActions: getLegalActions(state, guestId),
      statusMessage: formatLegacyTableStatus(this.#tableStatus),
      tableStatus: this.#tableStatus,
    });
  }

  /** 종료 중에는 마지막 알림만 전송하고 그 알림의 실패만 보고합니다. */
  async #send(peerId: string, message: HostToClientMessage) {
    const isCloseNotice = message.type === "notice" && message.code === "host-closed";
    if (this.#closing && !isCloseNotice) {
      return;
    }

    let sending: Promise<void> | undefined;
    try {
      sending = this.#transport.sendTo(peerId, serializeP2pMessage(message));
      this.#pendingSends.add(sending);
      await sending;
    } catch (cause) {
      if (this.#closing && !isCloseNotice) {
        return;
      }
      this.#reportError({
        code: "send-failed",
        message: cause instanceof Error ? cause.message : String(cause),
        peerId,
        cause,
      });
    } finally {
      if (sending) {
        this.#pendingSends.delete(sending);
      }
    }
  }

  #cancelTimer() {
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  /** 일부 게스트에게 전송하지 못해도 나머지 게스트 모두에게 마지막 알림을 보냅니다. */
  async #finishClose(errors: unknown[]) {
    await Promise.allSettled(this.#pendingSends);
    await Promise.allSettled(
      this.#seats.filter(isGuest).map(({ id }) =>
        this.#send(id, {
          type: "notice",
          code: "host-closed",
          message: "The host closed the room.",
        }),
      ),
    );

    try {
      await this.#transport.leave();
    } catch (error) {
      errors.push(error);
    }

    try {
      this.#onEvent?.({ ...this.#context(), type: "session-closed" });
    } catch (error) {
      errors.push(error);
    }

    if (errors.length === 1) {
      throw errors[0];
    }
    if (errors.length > 1) {
      throw new AggregateError(errors, "Failed to close host match session.");
    }
  }
}
