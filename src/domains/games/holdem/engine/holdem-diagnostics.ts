// cspell:words holdem
import type { HoldemEvent, HoldemObserver } from "../types/observability.ts";

/** 진단 버퍼에 보관할 최근 이벤트 수를 설정합니다. */
export interface HoldemDiagnosticsOptions {
  /** @defaultValue 50 */
  readonly maxEntries?: number;
}

/** 최근 이벤트를 도착 순서대로 보관하고 현재 구독자에게 알립니다. */
export class HoldemDiagnostics {
  readonly #maxEntries: number;
  readonly #events: HoldemEvent[] = [];
  readonly #listeners = new Set<HoldemObserver>();

  /**
   * 지정한 용량으로 빈 이벤트 버퍼를 생성합니다.
   *
   * @throws `RangeError` - `maxEntries`가 양의 정수가 아니면 동기적으로 던집니다.
   */
  constructor({ maxEntries = 50 }: HoldemDiagnosticsOptions = {}) {
    if (Number.isInteger(maxEntries) === false || maxEntries < 1) {
      throw new RangeError("maxEntries must be a positive integer.");
    }

    this.#maxEntries = maxEntries;
  }

  /** 이벤트를 먼저 기록하고 리스너에서 동기 오류가 발생해도 나머지 리스너에 계속 전달합니다. */
  readonly record: HoldemObserver = (event) => {
    if (this.#events.length === this.#maxEntries) {
      this.#events.shift();
    }
    this.#events.push(event);

    for (const listener of this.#listeners) {
      try {
        listener(event);
      } catch {
        // 진단 중 오류가 발생해도 게임과 다른 리스너는 계속 실행해야 합니다.
      }
    }
  };

  /** 보관 중인 이벤트의 스냅샷을 오래된 순으로 반환합니다. */
  getRecent(): readonly HoldemEvent[] {
    return [...this.#events];
  }

  /** 앞으로 발생할 이벤트를 구독하고 구독을 해제하는 함수를 반환합니다. */
  subscribe(listener: HoldemObserver): () => void {
    this.#listeners.add(listener);

    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** 구독을 유지한 채 보관 중인 이벤트를 삭제합니다. */
  clear(): void {
    this.#events.length = 0;
  }
}
