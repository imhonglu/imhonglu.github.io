// cspell:words holdem
import type { HoldemEvent, HoldemObserver } from "../types/observability.ts";

/** Controls how many recent events the diagnostics buffer retains. */
export interface HoldemDiagnosticsOptions {
  /** @defaultValue 50 */
  readonly maxEntries?: number;
}

/** Retains recent events in arrival order and notifies live subscribers. */
export class HoldemDiagnostics {
  readonly #maxEntries: number;
  readonly #events: HoldemEvent[] = [];
  readonly #listeners = new Set<HoldemObserver>();

  /**
   * Creates an empty event buffer with the requested capacity.
   *
   * @throws `RangeError` - Synchronously throws if `maxEntries` is not a positive integer.
   */
  constructor({ maxEntries = 50 }: HoldemDiagnosticsOptions = {}) {
    if (Number.isInteger(maxEntries) === false || maxEntries < 1) {
      throw new RangeError("maxEntries must be a positive integer.");
    }

    this.#maxEntries = maxEntries;
  }

  /** Records the event first and ignores synchronous listener errors so delivery continues. */
  readonly record: HoldemObserver = (event) => {
    if (this.#events.length === this.#maxEntries) {
      this.#events.shift();
    }
    this.#events.push(event);

    for (const listener of this.#listeners) {
      try {
        listener(event);
      } catch {
        // Diagnostics must not interrupt the game or other listeners.
      }
    }
  };

  /** Returns a snapshot of the retained events, oldest first. */
  getRecent(): readonly HoldemEvent[] {
    return [...this.#events];
  }

  /** Listens for future events and returns a function that stops delivery. */
  subscribe(listener: HoldemObserver): () => void {
    this.#listeners.add(listener);

    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** Removes retained events while preserving subscriptions. */
  clear(): void {
    this.#events.length = 0;
  }
}
