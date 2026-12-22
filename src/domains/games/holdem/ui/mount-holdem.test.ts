// @vitest-environment happy-dom
// cspell:words allin
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { HoldemDiagnostics } from "../engine/holdem-diagnostics.ts";
import { SoloMatchSession } from "../engine/solo-match-session.ts";
import { MockP2pHub } from "../testing/mock-p2p-hub.ts";
import type { HoldemEvent } from "../types/observability.ts";
import { HoldemP2pController } from "./holdem-p2p-controller.ts";
import { HoldemTableUi } from "./holdem-table-ui.ts";
import type { HoldemMountOptions } from "./mount-holdem.ts";
import { mountHoldem } from "./mount-holdem.ts";

const botDelayMs = 100;

/** Keeps the deck in rank order so the bot folds to the opening all-in. */
function mountTable(options: Omit<HoldemMountOptions, "onEvent"> = {}) {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });

  const container = document.createElement("div");
  const events: HoldemEvent[] = [];
  const dispose = mountHoldem(container, {
    locale: "en",
    botDelayMs,
    rng: () => 0.99,
    ...options,
    onEvent: (event) => events.push(event),
  });
  onTestFinished(dispose);

  function click(selector: string) {
    const button = container.querySelector(selector);
    if (button instanceof HTMLButtonElement) {
      button.click();
      return;
    }

    throw new Error(`Missing button ${selector}`);
  }

  return { container, events, dispose, click };
}

describe("mountHoldem", () => {
  it("opens a two-seat table with two visible player cards", () => {
    const { container, events } = mountTable();

    expect(container.querySelector('.holdem-seat-count [aria-pressed="true"]')?.textContent).toBe(
      "2P",
    );
    expect(container.querySelectorAll(".holdem-seat")).toHaveLength(2);
    expect(
      container.querySelectorAll(".holdem-player .holdem-card:not(.holdem-card--back)"),
    ).toHaveLength(2);
    expect(events).toMatchObject([{ type: "match-started", seatCount: 2, handNumber: 1 }]);
  });

  it("records solo events with the supplied clock before notifying the observer", () => {
    const diagnostics = new HoldemDiagnostics();
    const observed: HoldemEvent[] = [];
    const dispose = mountHoldem(document.createElement("div"), {
      diagnostics,
      now: () => 1234,
      onEvent: (event) => {
        expect(diagnostics.getRecent().at(-1)).toBe(event);
        observed.push(event);
      },
    });
    onTestFinished(dispose);

    dispose();

    expect(observed).toMatchObject([
      { type: "match-started", scope: "solo", timestamp: 1234 },
      { type: "session-closed", scope: "solo", timestamp: 1234 },
    ]);
    expect(diagnostics.getRecent()).toEqual(observed);
  });

  it("waits for the bot, settles the hand and deals the next hand on demand", async () => {
    const { container, events, click } = mountTable();

    click(".holdem-action-allin");
    await vi.advanceTimersByTimeAsync(botDelayMs - 1);
    expect(events.slice(1)).toMatchObject([{ type: "action-applied", actionType: "all-in" }]);
    expect(container.querySelector(".holdem-next-hand")).toBeNull();

    await vi.advanceTimersByTimeAsync(1);
    expect(events.slice(2)).toMatchObject([
      { type: "bot-acted", actionType: "fold" },
      { type: "hand-settled", handNumber: 1 },
    ]);

    click(".holdem-next-hand");
    expect(container.querySelector(".holdem-hand")?.textContent).toBe("Hand #2");
  });

  it("switches to four seats and retains them on restart", () => {
    const { container, events, click } = mountTable();

    click(".holdem-seat-count-4");
    expect(container.querySelector('.holdem-seat-count [aria-pressed="true"]')?.textContent).toBe(
      "4P",
    );
    expect(container.querySelectorAll(".holdem-seat")).toHaveLength(4);
    expect(events.at(-1)).toMatchObject({ type: "match-started", seatCount: 4 });

    click(".holdem-new-match");
    expect(events).toHaveLength(3);
    expect(events.at(-1)).toMatchObject({ type: "match-started", seatCount: 4 });
  });

  it("closes once and cancels the pending bot turn", async () => {
    const disposeSession = vi.spyOn(SoloMatchSession.prototype, "dispose");
    onTestFinished(() => disposeSession.mockRestore());
    const { container, events, click, dispose } = mountTable();
    click(".holdem-action-call");
    expect(vi.getTimerCount()).toBe(1);

    dispose();
    dispose();

    expect(disposeSession).toHaveBeenCalledTimes(1);
    expect(container.childElementCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(botDelayMs);
    expect(events.map(({ type }) => type)).toEqual([
      "match-started",
      "action-applied",
      "session-closed",
    ]);
  });

  it("removes the table and propagates session initialization errors", () => {
    const container = document.createElement("div");
    const error = new Error("Cannot start match");
    const onEvent = () => {
      throw error;
    };

    expect(() => mountHoldem(container, { onEvent })).toThrow(error);
    expect(container.childElementCount).toBe(0);
  });

  it("pauses a pending solo bot and resumes with a full delay on return", async () => {
    const { container, events, click } = mountTable();
    click(".holdem-action-allin");
    await vi.advanceTimersByTimeAsync(botDelayMs - 1);
    click('[data-testid="holdem-mode-p2p"]');

    expect(container.querySelector(".holdem-seat-count")?.hasAttribute("hidden")).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(botDelayMs * 2);
    expect(events.map(({ type }) => type)).toEqual(["match-started", "action-applied"]);

    click('[data-testid="holdem-mode-solo"]');
    expect(container.querySelector(".holdem-seat-count")?.hasAttribute("hidden")).toBe(false);
    expect(container.querySelector(".holdem-overlay")?.childElementCount).toBe(0);
    await vi.advanceTimersByTimeAsync(botDelayMs - 1);
    expect(events).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(events.slice(2)).toMatchObject([
      { scope: "solo", type: "bot-acted", actionType: "fold" },
      { scope: "solo", type: "hand-settled" },
    ]);
    expect(container.querySelector(".holdem-next-hand")).not.toBeNull();
  });

  it("opens multiplayer setup with the invitation code and no pending bots", () => {
    // At a four-seat table a bot must act before the human can play.
    const { container, click } = mountTable({
      locationSearch: "?room=PLAY23",
      initialSeatCount: 4,
    });
    const mode = container.querySelector('[data-testid="holdem-mode-p2p"]');
    const code = container.querySelector<HTMLInputElement>(
      '[data-testid="holdem-room-code-input"]',
    );

    expect(mode?.getAttribute("aria-pressed")).toBe("true");
    expect(code?.value).toBe("PLAY23");
    expect(code?.disabled).toBe(false);
    expect(container.querySelector(".holdem-new-match")?.hasAttribute("hidden")).toBe(true);
    expect(vi.getTimerCount()).toBe(0);

    click('[data-testid="holdem-mode-solo"]');
    expect(vi.getTimerCount()).toBe(1);
  });

  it("shares diagnostics across modes and sends table actions to the host", async () => {
    const diagnostics = new HoldemDiagnostics();
    const hub = new MockP2pHub();
    const copyText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    const { container, events, click, dispose } = mountTable({
      diagnostics,
      now: () => 1234,
      generateCode: () => hub.roomCode,
      getLocationUrl: () => "https://example.com/holdem",
      connectTransport: () => Promise.resolve(hub.connect("host")),
      copyText,
    });

    click(".holdem-mode-p2p");
    click(".holdem-create-room");
    await vi.waitFor(() => expect(container.querySelector(".holdem-lobby-copy")).not.toBeNull());
    click(".holdem-lobby-copy");
    expect(copyText).toHaveBeenCalledWith("https://example.com/holdem?room=PLAY23");
    click(".holdem-add-bot");
    click(".holdem-start-match");
    click(".holdem-action-call");

    expect(events).toMatchObject([
      { scope: "solo", type: "match-started", timestamp: 1234 },
      { scope: "host", type: "match-started", timestamp: 1234 },
      { scope: "host", type: "action-applied", actionType: "call", timestamp: 1234 },
    ]);
    expect(diagnostics.getRecent()).toEqual(events);

    dispose();
    await vi.waitFor(() => expect(hub.departures).toEqual(["host"]));
  });

  it.each([
    { eventType: "match-started", failP2p: false },
    { eventType: "session-closed", failP2p: false },
    { eventType: "session-closed", failP2p: true },
  ])(
    "preserves errors when $eventType and UI cleanup fail (P2P failure: $failP2p)",
    ({ eventType, failP2p }) => {
      const container = document.createElement("div");
      const p2pError = new Error("Failed to dispose room");
      const sessionError = new Error(`Failed to report ${eventType}`);
      const uiError = new Error("Failed to dispose table");
      if (failP2p) {
        const cleanupRoom = vi.spyOn(HoldemP2pController.prototype, "dispose");
        onTestFinished(() => cleanupRoom.mockRestore());
        cleanupRoom.mockImplementationOnce(function (this: HoldemP2pController) {
          cleanupRoom.mockRestore();
          this.dispose();
          throw p2pError;
        });
      }

      const cleanup = vi.spyOn(HoldemTableUi.prototype, "dispose");
      onTestFinished(() => cleanup.mockRestore());
      cleanup.mockImplementationOnce(function (this: HoldemTableUi) {
        cleanup.mockRestore();
        this.dispose();
        throw uiError;
      });

      let failure: AggregateError | undefined;
      try {
        const dispose = mountHoldem(container, {
          onEvent: (event) => {
            if (event.type === eventType) {
              throw sessionError;
            }
          },
        });
        onTestFinished(dispose);
        dispose();
      } catch (error) {
        if (error instanceof AggregateError === false) {
          throw error;
        }
        failure = error;
      }

      expect(container.childElementCount).toBe(0);
      expect(failure?.message).toBe("Failed to dispose Hold'em resources.");
      const expected = failP2p ? [p2pError, sessionError, uiError] : [sessionError, uiError];
      expect(failure?.errors).toHaveLength(expected.length);
      for (const [index, error] of expected.entries()) {
        expect(failure?.errors[index]).toBe(error);
      }
    },
  );
});
