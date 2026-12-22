// @vitest-environment happy-dom
// cspell:words allin
import { describe, expect, it, onTestFinished, vi } from "vitest";

import type { LegalActions, PlayerAction, PublicSeatView, SeatTableView } from "../types/game.ts";
import { HoldemTableUi } from "./holdem-table-ui.ts";

const viewer: PublicSeatView = {
  id: "A",
  name: "Alice",
  kind: "human",
  stack: 940,
  holeCards: [
    { rank: 14, suit: "hearts" },
    { rank: 13, suit: "spades" },
  ],
  holeCardCount: 2,
  streetBet: 0,
  totalBet: 60,
  hasFolded: false,
  isAllIn: false,
  isSittingOut: false,
};
const opponent: PublicSeatView = { ...viewer, id: "B", name: "Bob", holeCards: null };

const opening: SeatTableView = {
  viewerSeatId: "A",
  config: { startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  handNumber: 1,
  buttonIndex: 0,
  smallBlindSeatId: "A",
  bigBlindSeatId: "B",
  street: "flop",
  communityCards: [
    { rank: 2, suit: "diamonds" },
    { rank: 5, suit: "spades" },
    { rank: 9, suit: "hearts" },
  ],
  pot: 120,
  sidePots: [{ amount: 120, eligibleSeatIds: ["A", "B"] }],
  currentBet: 0,
  minRaiseIncrement: 20,
  actingSeatId: "A",
  seats: [viewer, opponent],
  log: [
    { street: "flop", actorId: "B", actorName: "Bob", action: { type: "check" }, chipsDelta: 0 },
  ],
  result: null,
  matchWinnerId: null,
};

const facingBet: SeatTableView = {
  ...opening,
  pot: 160,
  currentBet: 40,
  minRaiseIncrement: 40,
  seats: [viewer, { ...opponent, stack: 900, streetBet: 40, totalBet: 100 }],
  log: [
    {
      street: "flop",
      actorId: "B",
      actorName: "Bob",
      action: { type: "bet", amount: 40 },
      chipsDelta: 40,
    },
  ],
};

const finished: SeatTableView = {
  ...facingBet,
  actingSeatId: null,
  pot: 0,
  seats: [
    { ...viewer, hasFolded: true },
    { ...opponent, stack: 1060 },
  ],
  result: {
    reason: "fold",
    potAwarded: 160,
    payouts: { B: 160 },
    potBreakdown: [{ potIndex: 0, amount: 160, winners: ["B"], shares: { B: 160 } }],
    winners: ["B"],
    showdowns: [],
  },
};

const raising: LegalActions = {
  canFold: true,
  canCheck: false,
  callAmount: 40,
  canBet: false,
  canRaise: true,
  minBetTo: 80,
  maxBetTo: 940,
  canAllIn: true,
};
const betting: LegalActions = {
  ...raising,
  canFold: false,
  canCheck: true,
  callAmount: 0,
  canBet: true,
  canRaise: false,
  minBetTo: 20,
};

/** Each table owns a window listener and a connected container for focus tests. */
function mountTable() {
  const container = document.createElement("div");
  document.body.append(container);
  onTestFinished(() => container.remove());

  const onAction = vi.fn<(action: PlayerAction) => void>();
  const onNextHand = vi.fn<() => void>();
  const onNewMatch = vi.fn<() => void>();
  const onSeatCountChange = vi.fn<(count: 2 | 4 | 6) => void>();
  const ui = new HoldemTableUi(container, {
    initialSeatCount: 4,
    callbacks: { onAction, onNextHand, onNewMatch, onSeatCountChange },
  });
  onTestFinished(() => ui.dispose());

  function button(name: string) {
    const control = container.querySelector(`button[data-testid="holdem-${name}"]`);
    if (control instanceof HTMLButtonElement) {
      return control;
    }
    throw new Error(`Missing button: ${name}`);
  }

  return { ui, container, button, onAction, onNextHand, onNewMatch, onSeatCountChange };
}

function press(key: string) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("HoldemTableUi", () => {
  it("removes private cards when the viewer changes and renders only opaque backs", () => {
    const { ui, container } = mountTable();
    ui.render(
      {
        ...opening,
        viewerSeatId: "B",
        seats: [
          { ...viewer, holeCards: null },
          {
            ...opponent,
            holeCards: [
              { rank: 12, suit: "clubs" },
              { rank: 11, suit: "clubs" },
            ],
          },
        ],
      },
      betting,
    );
    expect(container.querySelector(".holdem-player .holdem-hole")?.textContent).toBe("QJ");
    expect(container.querySelector(".holdem-controls button")).toBeNull();

    ui.render(facingBet, raising);

    const faces = container.querySelectorAll(".holdem-player .holdem-card");
    expect(Array.from(faces, (card) => card.getAttribute("aria-label"))).toEqual([
      "A of hearts",
      "K of spades",
    ]);
    expect(container.querySelector(".holdem-player .holdem-name")?.textContent).toBe("Alice");
    expect(container.querySelector(".holdem-opponents .holdem-name")?.textContent).toBe("Bob");
    const backs = container.querySelectorAll(".holdem-opponents .holdem-card--back");
    expect(backs).toHaveLength(2);
    for (const back of backs) {
      expect(back.getAttribute("aria-label")).toBe("Face down");
      expect(back.textContent).toBe("");
      expect(back.childElementCount).toBe(0);
    }
    expect(container.outerHTML).not.toMatch(/clubs|Qc|Jc|QJ/u);
    expect(container.querySelectorAll(".holdem-board .holdem-card")).toHaveLength(3);
    expect(container.querySelectorAll(".holdem-empty-card")).toHaveLength(2);
    expect(container.querySelector(".holdem-history .holdem-decision")?.textContent).toBe("Bet 40");
  });

  it("keeps the toolbar slots and updates selection, status and match permissions", () => {
    const { ui, container, button, onNewMatch, onSeatCountChange } = mountTable();
    const extra = ui.getToolbarExtraSlot();
    const overlay = ui.getStageOverlaySlot();
    const mode = document.createElement("span");
    extra.append(mode);
    expect(button("seat-count-4").getAttribute("aria-pressed")).toBe("true");

    ui.render(opening, betting);
    expect(container.querySelector('[data-testid="holdem-app"]')?.getAttribute("lang")).toBe("en");
    expect(container.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe("Players");
    expect(container.querySelector('[role="status"]')?.textContent).toBe("Your turn");
    expect(button("seat-count-2").getAttribute("aria-pressed")).toBe("true");
    expect(button("seat-count-4").getAttribute("aria-pressed")).toBe("false");
    button("seat-count-6").click();
    button("new-match").click();
    expect(onSeatCountChange).toHaveBeenCalledWith(6);
    expect(onNewMatch).toHaveBeenCalledTimes(1);

    ui.render(facingBet, raising, { canStartNewMatch: false, statusMessage: "<Waiting>" });
    expect(button("new-match").disabled).toBe(true);
    expect(button("seat-count-6").disabled).toBe(true);
    expect(container.querySelector('[role="status"]')?.textContent).toBe("<Waiting>");
    expect(container.querySelector('[data-testid="holdem-toolbar-extra"]')).toBe(extra);
    expect(extra.firstElementChild).toBe(mode);
    expect(container.querySelector('[data-testid="holdem-overlay"]')).toBe(overlay);
    expect(container.querySelector('[data-testid="holdem-street"]')?.textContent).toBe("Flop");
    expect(container.querySelector('[data-testid="holdem-pot"]')?.textContent).toBe("Pot 160");
  });

  it("lists the main pot and two side pots and hides solo controls on request", () => {
    const { ui, container, button } = mountTable();
    ui.render(
      {
        ...opening,
        seats: [
          viewer,
          opponent,
          { ...opponent, id: "C", name: "Carol", stack: 0, totalBet: 40, isAllIn: true },
          { ...opponent, id: "D", name: "Dan", stack: 0, totalBet: 20, isAllIn: true },
        ],
        pot: 180,
        sidePots: [
          { amount: 80, eligibleSeatIds: ["A", "B", "C", "D"] },
          { amount: 60, eligibleSeatIds: ["A", "B", "C"] },
          { amount: 40, eligibleSeatIds: ["A", "B"] },
        ],
      },
      betting,
      { showSoloControls: false },
    );

    const shares = container.querySelectorAll(".holdem-pot-share");
    expect(Array.from(shares, (share) => share.textContent)).toEqual([
      "Main pot 80",
      "Side pot 1 60",
      "Side pot 2 40",
    ]);
    const picker = container.querySelector<HTMLElement>(".holdem-seat-count");
    expect(picker?.hidden).toBe(true);
    expect(picker?.textContent).toBe("2P4P6P");
    expect(button("new-match").hidden).toBe(true);

    ui.render(opening, betting);
    expect(picker?.hidden).toBe(false);
    expect(button("new-match").hidden).toBe(false);
    expect(container.querySelector(".holdem-pot-share")).toBeNull();
  });

  it("withdraws the next hand button and shortcuts when advancement is blocked", () => {
    const { ui, container, button, onNextHand } = mountTable();
    ui.render(finished, raising);
    const next = button("next-hand");
    expect(next.textContent).toBe("Next Hand");
    expect(container.querySelector(".holdem-status")?.textContent).toBe("Winner - Bob");
    expect(container.querySelector(".holdem-pot")?.textContent).toBe("Pot 160");

    ui.render(finished, raising, { canAdvanceHand: false });
    expect(container.querySelector(".holdem-next-hand")).toBeNull();
    next.click();
    expect(press("Enter")).toBe(false);
    expect(onNextHand).not.toHaveBeenCalled();
  });

  it("sends fold, call and all-in once per click and retires old controls", () => {
    const { ui, button, onAction } = mountTable();
    ui.render(facingBet, raising);
    const call = button("action-call");
    expect(call.textContent).toBe("Call 40");

    button("action-fold").click();
    call.click();
    button("action-allin").click();
    ui.render(opening, betting);
    call.click();
    button("action-check").click();

    expect(onAction.mock.calls).toEqual([
      [{ type: "fold" }],
      [{ type: "call" }],
      [{ type: "all-in" }],
      [{ type: "check" }],
    ]);
  });

  it("submits the selected opening bet and sizes raises after the call", () => {
    const { ui, container, button, onAction } = mountTable();
    ui.render(opening, betting);
    const slider = container.querySelector("input");
    if (slider === null) {
      throw new Error("Missing bet slider");
    }

    expect(slider.type).toBe("range");
    expect(slider.getAttribute("aria-label")).toBe("Bet");
    expect(slider.min).toBe("20");
    expect(slider.max).toBe("940");
    slider.value = "75";
    slider.dispatchEvent(new Event("input"));
    expect(button("action-bet").textContent).toBe("Bet 75");
    button("action-bet").click();

    ui.render(facingBet, raising);
    const raise = button("action-bet");
    expect(raise.textContent).toBe("Raise to 80");
    expect(button("quick-half").textContent).toBe("1/2");
    expect(button("quick-pot").textContent).toBe("Pot");
    expect(button("quick-max").textContent).toBe("Max");
    button("quick-half").click();
    expect(raise.textContent).toBe("Raise to 140");
    raise.click();
    button("quick-pot").click();
    expect(raise.textContent).toBe("Raise to 240");
    raise.click();
    button("quick-max").click();
    expect(raise.textContent).toBe("Raise to 940");
    raise.click();

    expect(onAction.mock.calls).toEqual([
      [{ type: "bet", amount: 75 }],
      [{ type: "raise", amount: 140 }],
      [{ type: "raise", amount: 240 }],
      [{ type: "raise", amount: 940 }],
    ]);
  });

  it("routes shortcuts to enabled decisions on the current turn", () => {
    const { ui, button, onAction, onNextHand } = mountTable();
    ui.render(facingBet, raising);
    expect(press("f")).toBe(true);
    expect(press("c")).toBe(true);
    expect(press("r")).toBe(true);
    button("action-bet").disabled = true;
    expect(press("r")).toBe(false);
    expect(press("n")).toBe(false);

    ui.render(opening, betting);
    expect(press("f")).toBe(false);
    expect(press("C")).toBe(true);
    expect(press("R")).toBe(true);
    expect(onAction.mock.calls).toEqual([
      [{ type: "fold" }],
      [{ type: "call" }],
      [{ type: "raise", amount: 80 }],
      [{ type: "check" }],
      [{ type: "bet", amount: 20 }],
    ]);

    ui.render(finished, raising);
    expect(press("n")).toBe(true);
    expect(press("Enter")).toBe(true);
    expect(onNextHand).toHaveBeenCalledTimes(2);
  });

  it("suspends action and hand shortcuts while an overlay covers the stage", () => {
    const { ui, onAction, onNextHand } = mountTable();
    ui.render(facingBet, raising);
    const overlay = ui.getStageOverlaySlot();
    overlay.append(document.createElement("div"));
    expect(press("f")).toBe(false);
    expect(press("c")).toBe(false);
    expect(press("r")).toBe(false);
    expect(onAction).not.toHaveBeenCalled();

    ui.render(finished, raising);
    expect(press("n")).toBe(false);
    expect(press("Enter")).toBe(false);
    expect(onNextHand).not.toHaveBeenCalled();

    overlay.replaceChildren();
    expect(press("Enter")).toBe(true);
    expect(onNextHand).toHaveBeenCalledTimes(1);
  });

  it.each(["input", "textarea", "select", "button", "a"])(
    "leaves shortcuts alone while a %s has focus",
    (tag) => {
      const { ui, container, onAction } = mountTable();
      ui.render(facingBet, raising);
      const field = document.createElement(tag);
      field.tabIndex = 0;
      container.append(field);
      field.focus();

      expect(document.activeElement).toBe(field);
      expect(press("c")).toBe(false);
      expect(onAction).not.toHaveBeenCalled();

      field.blur();
      expect(press("c")).toBe(true);
      expect(onAction).toHaveBeenCalledWith({ type: "call" });
    },
  );

  it("leaves keyboard input to descendants of the extra toolbar slot", () => {
    const { ui, onAction } = mountTable();
    ui.render(facingBet, raising);
    const mode = document.createElement("span");
    mode.tabIndex = 0;
    ui.getToolbarExtraSlot().append(mode);
    mode.focus();

    expect(document.activeElement).toBe(mode);
    expect(press("f")).toBe(false);
    expect(onAction).not.toHaveBeenCalled();
  });

  it("disposes twice without leaving listeners or rendering into the detached table", () => {
    const { ui, container, button, onAction, onNewMatch, onNextHand } = mountTable();
    ui.render(facingBet, raising);
    const root = container.querySelector(".holdem-app");
    const fold = button("action-fold");
    const restart = button("new-match");
    expect(root?.isConnected).toBe(true);

    ui.dispose();
    ui.dispose();
    expect(container.childElementCount).toBe(0);
    expect(press("f")).toBe(false);
    fold.click();
    restart.click();
    expect(onAction).not.toHaveBeenCalled();
    expect(onNewMatch).not.toHaveBeenCalled();

    ui.render(finished, raising);
    expect(container.childElementCount).toBe(0);
    expect(root?.querySelector(".holdem-action-fold")).toBe(fold);
    expect(root?.querySelector(".holdem-next-hand")).toBeNull();
    expect(press("Enter")).toBe(false);
    expect(onNextHand).not.toHaveBeenCalled();
  });
});
