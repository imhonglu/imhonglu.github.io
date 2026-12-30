import { describe, expect, it } from "vitest";

import { isViewerTurn } from "./is-viewer-turn.ts";

describe("isViewerTurn", () => {
  it("진행 중인 핸드에서 내 차례면 true를 반환한다", () => {
    expect(isViewerTurn({ result: null, viewerSeatId: "A", actingSeatId: "A" })).toBe(true);
  });

  it("상대 차례면 false를 반환한다", () => {
    expect(isViewerTurn({ result: null, viewerSeatId: "A", actingSeatId: "B" })).toBe(false);
  });

  it("정산이 끝나면 행동할 좌석에 내 ID가 남아 있어도 false를 반환한다", () => {
    const isMyTurn = isViewerTurn({
      viewerSeatId: "A",
      actingSeatId: "A",
      result: {
        reason: "fold",
        potAwarded: 20,
        payouts: { A: 20 },
        potBreakdown: [{ potIndex: 0, amount: 20, winners: ["A"], shares: { A: 20 } }],
        winners: ["A"],
        showdowns: [],
      },
    });

    expect(isMyTurn).toBe(false);
  });

  it("관전 중에는 행동할 좌석이 없어도 false를 반환한다", () => {
    expect(isViewerTurn({ result: null, viewerSeatId: null, actingSeatId: null })).toBe(false);
  });
});
