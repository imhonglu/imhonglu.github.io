// cspell:words holdem preflop
import { DEFAULT_HOLDEM_SPEED } from "../constants/pacing.ts";
import type { HoldemSpeed } from "../constants/pacing.ts";
import { SOLO_SEAT_COUNTS, type SoloSeatCount } from "../constants/solo-seat-counts.ts";
import type {
  GameState,
  LegalActions,
  MatchConfig,
  PlayerAction,
  SeatId,
  SeatSetup,
  SeatTableView,
} from "../types/game.ts";
import type { HoldemObserver } from "../types/observability.ts";
import { applyAction } from "./apply-action.ts";
import { BotTurnScheduler } from "./bot-turn-scheduler.ts";
import { createMatch } from "./create-match.ts";
import { getLegalActions } from "./get-legal-actions.ts";
import { projectTableView } from "./project-table-view.ts";
import { startNextHand } from "./start-next-hand.ts";

/** 모든 1인 대전에서 플레이어의 자리를 나타냅니다. */
const SOLO_PLAYER_ID = "player";

/** 세션의 특정 시점에 플레이어가 볼 수 있는 정보와 선택할 수 있는 행동을 담습니다. */
export interface SoloSessionSnapshot {
  readonly seatCount: SoloSeatCount;
  readonly speed: HoldemSpeed;
  readonly view: SeatTableView;
  readonly legalActions: LegalActions;
  readonly isPaused: boolean;
}

/** 1인 대전 세션의 초기 테이블 구성, 시간 설정, 난수 생성기와 관찰자를 지정합니다. */
export interface SoloMatchSessionOptions {
  /**
   * 플레이어를 포함한 첫 테이블의 좌석 수를 지정합니다.
   *
   * @defaultValue `2`
   */
  readonly initialSeatCount?: SoloSeatCount;
  readonly config?: Partial<MatchConfig>;
  /**
   * 핸드나 대전이 바뀌어도 유지할 초기 진행 속도를 지정합니다.
   *
   * @defaultValue `"normal"`
   */
  readonly initialSpeed?: HoldemSpeed;
  /** 모든 봇 차례에 진행 속도 설정보다 우선하는 고정 대기 시간을 밀리초 단위로 지정합니다. */
  readonly botDelayMs?: number;
  /**
   * 카드를 나누고 진행 속도를 조절하며 봇의 행동을 선택할 때 사용할 난수 생성기를 지정합니다.
   *
   * @defaultValue `Math.random`
   */
  readonly rng?: () => number;
  /**
   * 이벤트 발생 시각을 밀리초 단위로 반환하는 함수를 지정합니다.
   *
   * @defaultValue `Date.now`
   */
  readonly now?: () => number;
  readonly onUpdate?: (snapshot: SoloSessionSnapshot) => void;
  /**
   * 대전을 시작하거나 세션을 종료할 때만 관찰자의 오류를 호출자에게 전달합니다.
   *
   * @remarks
   * 최초 `match-started` 관찰자가 오류를 던지면 초기 상태를 전달하기 전에 생성이 실패합니다.
   * 재시작한 대전이 여전히 유효하면 새 상태를 전달하고 필요한 봇 행동을 예약한 뒤 관찰자 오류를 전파합니다.
   */
  readonly onEvent?: HoldemObserver;
}

/** 대전 상태를 내부에서 관리하고 봇의 행동을 한 번에 하나씩 예약합니다. */
export class SoloMatchSession {
  #state: GameState;
  #publishVersion = 0;
  #seatCount: SoloSeatCount;
  #speed: HoldemSpeed;
  #hasPendingStreetBeat = false;
  readonly #botScheduler = new BotTurnScheduler();
  #isPaused = false;
  #isDisposed = false;
  readonly #config: Partial<MatchConfig> | undefined;
  readonly #botDelayMs: number | undefined;
  readonly #rng: () => number;
  readonly #now: () => number;
  readonly #onUpdate: SoloMatchSessionOptions["onUpdate"];
  readonly #onLifecycleEvent: HoldemObserver | undefined;
  readonly #onHandEvent: HoldemObserver | undefined;

  /** 대전을 시작하고 플레이어에게 보이는 초기 상태를 즉시 전달합니다. */
  constructor(options: SoloMatchSessionOptions = {}) {
    this.#seatCount = options.initialSeatCount ?? SOLO_SEAT_COUNTS[0];
    this.#config = options.config;
    this.#speed = options.initialSpeed ?? DEFAULT_HOLDEM_SPEED;
    this.#botDelayMs = options.botDelayMs;
    this.#rng = options.rng ?? Math.random;
    this.#now = options.now ?? Date.now;
    this.#onUpdate = options.onUpdate;

    const { onEvent } = options;
    this.#onLifecycleEvent = onEvent;
    if (onEvent) {
      this.#onHandEvent = (event) => {
        try {
          onEvent(event);
        } catch {
          // 행동 이벤트를 처리하는 관찰자에서 오류가 발생해도 정산 이벤트는 전달해야 합니다.
        }
      };
    }

    this.#state = this.#createMatch(this.#seatCount);
    this.#publishMatchStart();
    this.#publishHand();
  }

  /** 플레이어에게 보이는 현재 테이블 상태와 선택할 수 있는 행동을 반환합니다. */
  getSnapshot(): SoloSessionSnapshot {
    return {
      seatCount: this.#seatCount,
      speed: this.#speed,
      view: projectTableView(this.#state, SOLO_PLAYER_ID),
      legalActions: getLegalActions(this.#state, SOLO_PLAYER_ID),
      isPaused: this.#isPaused,
    };
  }

  /** 엔진이 플레이어의 행동을 받아들였는지 반환합니다. */
  submitAction(action: PlayerAction): boolean {
    if (this.#isDisposed || this.#isPaused || this.#state.actingSeatId === null) {
      return false;
    }

    return this.#applyAction(SOLO_PLAYER_ID, action);
  }

  /** 핸드 정산이 끝나고 대전 승자가 아직 정해지지 않았을 때만 다음 핸드를 시작합니다. */
  nextHand(): boolean {
    if (
      this.#isDisposed ||
      this.#isPaused ||
      this.#state.result === null ||
      this.#state.matchWinnerId !== null
    ) {
      return false;
    }

    this.#state = startNextHand(this.#state, this.#rng);
    this.#hasPendingStreetBeat = false;
    this.#publishHand();
    return true;
  }

  /**
   * 일시 정지 상태와 세션 설정을 유지한 채 새 대전을 시작합니다.
   *
   * @remarks
   * `match-started` 관찰자가 세션을 종료하거나 다른 대전을 시작하면 이 대전의 첫 핸드 전달과 봇 예약을 건너뜁니다.
   *
   * @throws 관찰자만 실패하면 유효한 대전의 새 상태를 전달하고 필요한 봇 행동을 예약한 뒤 원래 오류를 던집니다.
   * 세션이 종료되었거나 대전이 교체되었으면 관찰자 오류를 즉시 다시 던집니다.
   * @throws 첫 핸드 전달만 실패하면 해당 오류를 그대로 던집니다.
   * @throws `AggregateError` 대전 시작 알림과 첫 핸드 전달이 모두 실패하면 두 오류를 발생 순서대로 담아 던집니다.
   */
  newMatch(seatCount: SoloSeatCount = this.#seatCount): boolean {
    if (this.#isDisposed) {
      return false;
    }

    const state = this.#createMatch(seatCount);
    this.#botScheduler.cancel();
    this.#seatCount = seatCount;
    this.#state = state;
    this.#hasPendingStreetBeat = false;
    const publishVersion = ++this.#publishVersion;

    try {
      this.#publishMatchStart();
    } catch (observerError) {
      if (publishVersion !== this.#publishVersion) {
        throw observerError;
      }

      try {
        this.#publishHand();
      } catch (handError) {
        throw new AggregateError([observerError, handError], "Failed to publish solo match start.");
      }

      throw observerError;
    }

    if (publishVersion === this.#publishVersion) {
      this.#publishHand();
    }
    return true;
  }

  /** 테이블 상태를 다시 전달하지 않고 새 속도에 맞춰 봇의 대기 시간을 처음부터 다시 잽니다. */
  setSpeed(speed: HoldemSpeed): void {
    if (this.#isDisposed || this.#speed === speed) {
      return;
    }

    this.#speed = speed;
    if (this.#botScheduler.isPending) {
      this.#botScheduler.cancel();
      this.#scheduleBot();
    }
  }

  /** 게임을 일시 정지하거나 재개하며, 재개 시 대기 중이던 봇은 대기 시간 전체를 다시 기다립니다. */
  setPaused(isPaused: boolean): void {
    if (this.#isDisposed || this.#isPaused === isPaused) {
      return;
    }

    this.#isPaused = isPaused;
    if (isPaused) {
      this.#botScheduler.cancel();
    }
    this.#update();
  }

  /** 예약한 행동을 취소하고 세션 종료를 한 번만 알립니다. */
  dispose(): void {
    if (this.#isDisposed) {
      return;
    }

    this.#botScheduler.cancel();
    this.#isDisposed = true;
    this.#publishVersion++;
    this.#onLifecycleEvent?.({ type: "session-closed", scope: "solo", timestamp: this.#now() });
  }

  #createMatch(seatCount: SoloSeatCount) {
    const seats: SeatSetup[] = [{ id: SOLO_PLAYER_ID, name: "Player", kind: "human" }];
    for (let index = 1; index < seatCount; index++) {
      seats.push({ id: `bot-${index}`, name: `Bot ${index}`, kind: "bot" });
    }

    return createMatch(seats, this.#config, this.#rng);
  }

  /** 첫 핸드의 상태를 전달하기 전에 대전 시작을 알립니다. */
  #publishMatchStart() {
    this.#onLifecycleEvent?.({
      type: "match-started",
      scope: "solo",
      timestamp: this.#now(),
      handNumber: this.#state.handNumber,
      seatCount: this.#seatCount,
    });
  }

  /** 해당 좌석의 차례인지 엔진이 확인하도록 하고 거절 사유를 그대로 유지합니다. */
  #applyAction(seatId: SeatId, action: PlayerAction): boolean {
    const { handNumber, street: previousStreet } = this.#state;
    try {
      this.#state = applyAction(this.#state, action, seatId);
    } catch (error) {
      if (seatId !== SOLO_PLAYER_ID || error instanceof Error === false) {
        throw error;
      }

      this.#onHandEvent?.({
        type: "action-rejected",
        scope: "solo",
        timestamp: this.#now(),
        handNumber,
        seatId,
        code: "illegal-action",
        reason: error.message,
      });
      return false;
    }

    this.#hasPendingStreetBeat =
      this.#state.street !== previousStreet && this.#state.street !== "preflop";
    this.#publishHand();
    return true;
  }

  /** 카드를 나누거나 행동을 반영한 상태를 먼저 전달한 뒤 기록된 행동과 정산 결과를 알립니다. */
  #publishHand() {
    const { result, handNumber, log } = this.#state;
    const lastAction = log.at(-1);
    this.#update();

    if (lastAction) {
      this.#onHandEvent?.({
        type: lastAction.actorId === SOLO_PLAYER_ID ? "action-applied" : "bot-acted",
        scope: "solo",
        timestamp: this.#now(),
        handNumber,
        seatId: lastAction.actorId,
        actionType: lastAction.action.type,
      });
    }

    if (result) {
      this.#onHandEvent?.({
        type: "hand-settled",
        scope: "solo",
        timestamp: this.#now(),
        handNumber,
        reason: result.reason,
        potAwarded: result.potAwarded,
        winners: [...result.winners],
      });
    }
  }

  /** 플레이어에게 보이는 상태를 전달한 뒤 현재 차례인 봇의 행동을 예약합니다. */
  #update() {
    this.#publishVersion++;
    this.#onUpdate?.(this.getSnapshot());
    this.#scheduleBot();
  }

  /** 새 베팅 라운드에서 첫 행동이 나올 때까지 보드 확인용 대기 시간을 유지합니다. */
  #scheduleBot() {
    const state = this.#state;
    const { actingSeatId } = state;
    if (
      this.#isDisposed ||
      this.#isPaused ||
      this.#botScheduler.isPending ||
      actingSeatId === null ||
      actingSeatId === SOLO_PLAYER_ID
    ) {
      return;
    }

    this.#botScheduler.schedule({
      state,
      seatId: actingSeatId,
      speed: this.#speed,
      isNewStreet: this.#hasPendingStreetBeat,
      explicitDelayMs: this.#botDelayMs,
      rng: this.#rng,
      onDecision: (action) => this.#applyAction(actingSeatId, action),
    });
  }
}
