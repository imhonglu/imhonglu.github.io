import { HoldemDiagnostics } from "../engine/holdem-diagnostics.ts";
import type { SoloSeatCount } from "../engine/solo-match-session.ts";
import { SoloMatchSession } from "../engine/solo-match-session.ts";
import type { HoldemObserver } from "../types/observability.ts";
import { HoldemTableUi } from "./holdem-table-ui.ts";

/** Table settings, timing and event reporting for a solo match. */
export interface HoldemMountOptions {
  /** @defaultValue `"en"` */
  readonly locale?: string;
  /** @defaultValue `2` */
  readonly initialSeatCount?: SoloSeatCount;
  /** @defaultValue `350` milliseconds */
  readonly botDelayMs?: number;
  /** @defaultValue `Math.random` */
  readonly rng?: () => number;
  /** @defaultValue `Date.now` */
  readonly now?: () => number;
  /** @defaultValue A new diagnostics instance for this table. */
  readonly diagnostics?: HoldemDiagnostics;
  /** Receives each event after diagnostics records it. */
  readonly onEvent?: HoldemObserver;
}

/**
 * Mounts a solo table and returns an idempotent disposer for the session and UI.
 *
 * @throws `AggregateError` if initialization and cleanup both fail or multiple disposals fail.
 * A single failure is rethrown unchanged.
 */
export function mountHoldem(container: HTMLElement, options: HoldemMountOptions = {}): () => void {
  const { locale, initialSeatCount, botDelayMs, rng, now } = options;
  const diagnostics = options.diagnostics ?? new HoldemDiagnostics();
  let session: SoloMatchSession | undefined;
  const ui = new HoldemTableUi(container, {
    locale,
    initialSeatCount,
    callbacks: {
      onAction: (action) => session?.submitAction(action),
      onNextHand: () => session?.nextHand(),
      onNewMatch: () => session?.newMatch(),
      onSeatCountChange: (count) => session?.newMatch(count),
    },
  });

  /** Preserves the initial failure before any errors from releasing resources in reverse order. */
  function disposeResources(...errors: unknown[]) {
    try {
      session?.dispose();
    } catch (error) {
      errors.push(error);
    }

    try {
      ui.dispose();
    } catch (error) {
      errors.push(error);
    }

    if (errors.length === 1) {
      throw errors[0];
    }
    if (errors.length > 1) {
      throw new AggregateError(errors, "Failed to dispose Hold'em resources.");
    }
  }

  try {
    session = new SoloMatchSession({
      initialSeatCount,
      botDelayMs,
      rng,
      now,
      onEvent: (event) => {
        diagnostics.record(event);
        options.onEvent?.(event);
      },
      onUpdate: ({ view, legalActions }) => ui.render(view, legalActions),
    });
  } catch (error) {
    disposeResources(error);
  }

  let isDisposed = false;
  return () => {
    if (isDisposed) {
      return;
    }

    isDisposed = true;
    disposeResources();
  };
}
