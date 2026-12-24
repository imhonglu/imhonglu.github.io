// cspell:words holdem
import { describe, expect, it, vi } from "vitest";

import type { HoldemEvent, HoldemObserver } from "../types/observability.ts";
import { HoldemDiagnostics } from "./holdem-diagnostics.ts";

function notice(timestamp: number): HoldemEvent {
  return { type: "ui-notice", scope: "ui", timestamp, code: "ready", message: "Ready" };
}

describe("HoldemDiagnostics", () => {
  it.each([0, -1, 1.5, Number.NaN, Infinity, -Infinity])(
    "rejects a capacity of %s",
    (maxEntries) => {
      expect(() => new HoldemDiagnostics({ maxEntries })).toThrow(RangeError);
    },
  );

  it("keeps the most recent 50 events by default", () => {
    const diagnostics = new HoldemDiagnostics();
    const events = Array.from({ length: 51 }, (_, index) => notice(index));
    for (const event of events) {
      diagnostics.record(event);
    }

    expect(diagnostics.getRecent()).toEqual(events.slice(1));
  });

  it("evicts in arrival order without changing earlier snapshots", () => {
    const diagnostics = new HoldemDiagnostics({ maxEntries: 2 });
    diagnostics.record(notice(3));
    diagnostics.record(notice(1));
    const snapshot = diagnostics.getRecent();

    diagnostics.record(notice(2));
    expect(diagnostics.getRecent()).toEqual([notice(1), notice(2)]);

    diagnostics.clear();
    expect(diagnostics.getRecent()).toEqual([]);
    expect(snapshot).toEqual([notice(3), notice(1)]);
  });

  it("records before delivery and continues after a listener throws", () => {
    const diagnostics = new HoldemDiagnostics();
    const snapshots: (readonly HoldemEvent[])[] = [];
    const listener = vi.fn<HoldemObserver>();
    diagnostics.subscribe(() => {
      snapshots.push(diagnostics.getRecent());
      throw new Error("Listener failed");
    });
    diagnostics.subscribe(listener);

    const event = notice(1);
    diagnostics.record(event);

    expect(snapshots).toEqual([[event]]);
    expect(listener).toHaveBeenCalledExactlyOnceWith(event);
    expect(diagnostics.getRecent()).toEqual([event]);
  });

  it("delivers detached calls after recording and keeps subscriptions across clears", () => {
    const diagnostics = new HoldemDiagnostics({ maxEntries: 1 });
    const { record } = diagnostics;
    const listener = vi.fn<HoldemObserver>();
    const snapshots: (readonly HoldemEvent[])[] = [];
    const unsubscribe = diagnostics.subscribe(listener);
    const stopWatching = diagnostics.subscribe(() => {
      snapshots.push(diagnostics.getRecent());
    });

    record(notice(1));
    unsubscribe();
    diagnostics.clear();
    record(notice(2));
    stopWatching();
    record(notice(3));

    expect(listener).toHaveBeenCalledExactlyOnceWith(notice(1));
    expect(snapshots).toEqual([[notice(1)], [notice(2)]]);
    expect(diagnostics.getRecent()).toEqual([notice(3)]);
  });
});
