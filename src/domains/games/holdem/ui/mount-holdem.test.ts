// @vitest-environment happy-dom
// cspell:words allin
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { HoldemDiagnostics } from "../engine/holdem-diagnostics.ts";
import { SoloMatchSession } from "../engine/solo-match-session.ts";
import type { HoldemEvent } from "../types/observability.ts";
import { HoldemTableUi } from "./holdem-table-ui.ts";
import { mountHoldem } from "./mount-holdem.ts";

const botDelayMs = 100;

/** Keeps the deck in rank order so the bot folds to the opening all-in. */
function mountTable() {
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

    expect(container.querySelector('[aria-pressed="true"]')?.textContent).toBe("2P");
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
    expect(container.querySelector('[aria-pressed="true"]')?.textContent).toBe("4P");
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

  it.each(["match-started", "session-closed"])(
    "preserves both errors when %s and UI cleanup fail",
    (eventType) => {
      const container = document.createElement("div");
      const sessionError = new Error(`Failed to report ${eventType}`);
      const uiError = new Error("Failed to dispose table");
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
      expect(failure?.errors).toHaveLength(2);
      expect(failure?.errors[0]).toBe(sessionError);
      expect(failure?.errors[1]).toBe(uiError);
    },
  );
});
