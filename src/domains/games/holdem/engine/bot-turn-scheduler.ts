// cspell:words holdem
import type { HoldemSpeed } from "../constants/pacing.ts";
import type { GameState, PlayerAction, SeatId } from "../types/game.ts";
import { decideBotAction } from "./decide-bot-action.ts";
import { getLegalActions } from "./get-legal-actions.ts";
import { projectTableView } from "./project-table-view.ts";
import { resolveBotDelay } from "./resolve-bot-delay.ts";

/** 봇이 행동할 차례의 테이블 상태와 대기 조건, 결정한 행동을 받을 콜백을 지정합니다. */
export interface BotTurnScheduleInput {
  readonly state: GameState;
  readonly seatId: SeatId;
  readonly speed: HoldemSpeed;
  readonly isNewStreet: boolean;
  /** 밀리초 단위로 지정하며 기본 대기 시간보다 우선합니다. */
  readonly explicitDelayMs?: number;
  readonly rng: () => number;
  readonly onDecision: (action: PlayerAction) => void;
}

/** 한 번에 한 봇의 차례만 예약하고 대기 시간이 지나면 선택한 행동을 세션에 전달합니다. */
export class BotTurnScheduler {
  #generation = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;

  /** 봇의 행동을 기다리는 타이머가 있는지 반환합니다. */
  get isPending(): boolean {
    return this.#timer !== undefined;
  }

  /**
   * 기존 예약을 교체하고 예약 시점의 테이블을 기준으로 봇의 행동을 결정합니다.
   *
   * @remarks
   * 대기 시간은 동기적으로 계산합니다. 타이머가 실행되면 봇의 행동을 결정하고
   * `onDecision`을 호출합니다. 호출 직전에는 이미 대기 상태가 해제되어 있습니다.
   * 타이머 내부 예외는 타이머 컨텍스트로 전파되므로 `schedule`을 감싼 `try/catch`로 잡을 수 없습니다.
   *
   * @throws 대기 시간을 계산할 때 `rng`가 동기적으로 던진 예외를 그대로 전파합니다.
   */
  schedule(input: BotTurnScheduleInput): void {
    this.cancel();
    const generation = this.#generation;

    const { state, seatId, speed, isNewStreet, explicitDelayMs, rng, onDecision } = input;
    const legalActions = getLegalActions(state, seatId);
    const delayMs = resolveBotDelay({
      state,
      legalActions,
      speed,
      isNewStreet,
      explicitDelayMs,
      rng,
    });

    if (generation !== this.#generation) {
      return;
    }

    this.#timer = setTimeout(() => {
      if (generation !== this.#generation) {
        return;
      }

      this.#timer = undefined;
      const action = decideBotAction(projectTableView(state, seatId), legalActions, rng);
      if (generation !== this.#generation) {
        return;
      }

      onDecision(action);
    }, delayMs);
  }

  /** 대기 중인 봇의 행동을 취소합니다. */
  cancel(): void {
    this.#generation += 1;
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }
}
