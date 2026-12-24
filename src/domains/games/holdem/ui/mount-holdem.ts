import type { HoldemSoundPlayer } from "../audio/holdem-sound-engine.ts";
import {
  DEFAULT_HOLDEM_SPEED,
  HOLDEM_STORAGE_KEYS,
  type HoldemSpeed,
} from "../constants/pacing.ts";
import { HoldemDiagnostics } from "../engine/holdem-diagnostics.ts";
import { isHoldemSpeed } from "../engine/is-holdem-speed.ts";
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
  /** Overrides the saved speed, which defaults to normal. */
  readonly initialSpeed?: HoldemSpeed;
  /** Overrides the saved mute setting, which defaults to sound on. */
  readonly initialMuted?: boolean;
  /** Overrides the saved hint setting, which defaults to enabled. */
  readonly initialHintEnabled?: boolean;
  /** Overrides the saved deck tracker setting, which defaults to visible. */
  readonly initialTrackerVisible?: boolean;
  /** An optional player whose lifetime stays with the caller. */
  readonly sound?: HoldemSoundPlayer;
  /** Overrides speed-based bot pacing with a fixed delay in milliseconds. */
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

function readPreference(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Only an explicit opt-out disables a viewer aid. */
function readEnabledPreference(key: string) {
  const value = readPreference(key);
  return value !== "0" && value !== "false";
}

function savePreference(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // The current table still uses the selection when storage is unavailable.
  }
}

/**
 * Mounts a shared table and returns an idempotent disposer for both modes and the UI.
 *
 * @throws `AggregateError` if initialization and cleanup both fail or multiple disposals fail.
 * A single failure is rethrown unchanged.
 */
export function mountHoldem(container: HTMLElement, options: HoldemMountOptions = {}): () => void {
  const { locale, initialSeatCount, botDelayMs, rng, now, onEvent } = options;
  const speed = options.initialSpeed ?? readPreference(HOLDEM_STORAGE_KEYS.speed);
  const initialSpeed = isHoldemSpeed(speed) ? speed : DEFAULT_HOLDEM_SPEED;
  const muted = options.initialMuted ?? readPreference(HOLDEM_STORAGE_KEYS.muted);
  const initialMuted = muted === true || muted === "1" || muted === "true";
  const diagnostics = options.diagnostics ?? new HoldemDiagnostics();
  const initialRoomCode = parseRoomCodeFromSearch(options.locationSearch ?? window.location.search);
  let solo: SoloMatchSession | undefined;
  let p2p: HoldemP2pController | undefined;
  let wasPaused = false;
  let hasPendingNewMatch = false;

  function activeSession() {
    return p2p?.getMode() === "p2p" ? p2p : solo;
  }

  function newSoloMatch(count?: SoloSeatCount) {
    if (p2p?.getMode() === "solo") {
      hasPendingNewMatch = true;
      try {
        solo?.newMatch(count);
      } finally {
        hasPendingNewMatch = false;
      }
    }
  }

  const ui = new HoldemTableUi(container, {
    locale,
    initialSeatCount,
    initialSpeed,
    initialMuted,
    initialHintEnabled:
      options.initialHintEnabled ?? readEnabledPreference(HOLDEM_STORAGE_KEYS.hint),
    initialTrackerVisible:
      options.initialTrackerVisible ?? readEnabledPreference(HOLDEM_STORAGE_KEYS.tracker),
    sound: options.sound,
    callbacks: {
      onAction: (action) => activeSession()?.submitAction(action),
      onNextHand: () => activeSession()?.nextHand(),
      onNewMatch: newSoloMatch,
      onRematch: () => {
        if (p2p?.getMode() === "p2p") {
          p2p.rematch();
        } else {
          newSoloMatch();
        }
      },
      onReturnToLobby: () => {
        if (p2p?.getMode() === "p2p") {
          p2p.returnToLobby();
        }
      },
      onSeatCountChange: newSoloMatch,
      onSpeedChange: (speed) => {
        solo?.setSpeed(speed);
        p2p?.setSpeed(speed);
        savePreference(HOLDEM_STORAGE_KEYS.speed, speed);
      },
      onMuteChange: (muted) => savePreference(HOLDEM_STORAGE_KEYS.muted, muted ? "1" : "0"),
      onHintChange: (enabled) => savePreference(HOLDEM_STORAGE_KEYS.hint, enabled ? "1" : "0"),
      onTrackerChange: (visible) =>
        savePreference(HOLDEM_STORAGE_KEYS.tracker, visible ? "1" : "0"),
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
      initialSpeed,
      botDelayMs,
      rng,
      now,
      onEvent: (event) => {
        diagnostics.record(event);
        onEvent?.(event);
      },
      onUpdate: ({ view, legalActions, isPaused }) => {
        const forceNewHand = hasPendingNewMatch;
        hasPendingNewMatch = false;
        if (isPaused && wasPaused) {
          return;
        }
        const hasModeChanged = isPaused !== wasPaused;
        wasPaused = isPaused;
        ui.render(view, legalActions, {
          showSoloControls: isPaused === false,
          forceNewHand,
          suppressTransition: hasModeChanged,
        });
      },
    });
    p2p = new HoldemP2pController({
      ui,
      labels: getHoldemLabels(locale),
      initialRoomCode,
      speed: initialSpeed,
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
