import { HoldemDiagnostics } from "../engine/holdem-diagnostics.ts";
import type { SoloSeatCount } from "../engine/solo-match-session.ts";
import { SoloMatchSession } from "../engine/solo-match-session.ts";
import { parseRoomCodeFromSearch } from "../net/parse-room-code-from-search.ts";
import type { HoldemObserver } from "../types/observability.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";
import type { HoldemP2pControllerOptions } from "./holdem-p2p-controller.ts";
import { HoldemP2pController } from "./holdem-p2p-controller.ts";
import { HoldemTableUi } from "./holdem-table-ui.ts";

/** Table settings, shared event reporting and multiplayer services. */
export interface HoldemMountOptions extends Pick<
  HoldemP2pControllerOptions,
  "getLocationUrl" | "connectTransport" | "copyText" | "generateCode"
> {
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
  /**
   * Query string used to open room setup for an invitation.
   *
   * @defaultValue `window.location.search`
   */
  readonly locationSearch?: string;
}

/**
 * Mounts a shared table and returns an idempotent disposer for both modes and the UI.
 *
 * @throws `AggregateError` if initialization and cleanup both fail or multiple disposals fail.
 * A single failure is rethrown unchanged.
 */
export function mountHoldem(container: HTMLElement, options: HoldemMountOptions = {}): () => void {
  const { locale, initialSeatCount, botDelayMs, rng, now, onEvent } = options;
  const diagnostics = options.diagnostics ?? new HoldemDiagnostics();
  const initialRoomCode = parseRoomCodeFromSearch(options.locationSearch ?? window.location.search);
  let solo: SoloMatchSession | undefined;
  let p2p: HoldemP2pController | undefined;

  function activeSession() {
    return p2p?.getMode() === "p2p" ? p2p : solo;
  }

  function newSoloMatch(count?: SoloSeatCount) {
    if (p2p?.getMode() === "solo") {
      solo?.newMatch(count);
    }
  }

  const ui = new HoldemTableUi(container, {
    locale,
    initialSeatCount,
    callbacks: {
      onAction: (action) => activeSession()?.submitAction(action),
      onNextHand: () => activeSession()?.nextHand(),
      onNewMatch: newSoloMatch,
      onSeatCountChange: newSoloMatch,
    },
  });

  /** Preserves the initial failure before any errors from releasing resources in reverse order. */
  function disposeResources(...errors: unknown[]) {
    try {
      p2p?.dispose();
    } catch (error) {
      errors.push(error);
    }

    try {
      solo?.dispose();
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
    solo = new SoloMatchSession({
      initialSeatCount,
      botDelayMs,
      rng,
      now,
      onEvent: (event) => {
        diagnostics.record(event);
        onEvent?.(event);
      },
      onUpdate: ({ view, legalActions, isPaused }) =>
        ui.render(view, legalActions, { showSoloControls: isPaused === false }),
    });
    p2p = new HoldemP2pController({
      ui,
      labels: getHoldemLabels(locale),
      initialRoomCode,
      onModeChange: (mode) => solo?.setPaused(mode === "p2p"),
      diagnostics,
      onEvent,
      now,
      botDelayMs,
      rng,
      getLocationUrl: options.getLocationUrl,
      connectTransport: options.connectTransport,
      copyText: options.copyText,
      generateCode: options.generateCode,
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
