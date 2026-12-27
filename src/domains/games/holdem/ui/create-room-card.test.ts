// @vitest-environment happy-dom
// cspell:words labelledby
import { describe, expect, it, vi } from "vitest";

import { createRoomCard } from "./create-room-card.ts";

const options = { testId: "p2p-lobby", closeLabel: "닫기", onClose: () => {} };

describe("createRoomCard", () => {
  it("방 카드에 테스트 ID 접두사를 붙이고 한 열의 너비를 제한한다", () => {
    const { element } = createRoomCard(options);

    expect(element.getAttribute("data-testid")).toBe("holdem-p2p-lobby");
    expect(element.classList).toContain("w-[min(100%,32rem)]");
    expect(element.classList).toContain("grid-cols-1");
  });

  it("카드 안의 제목으로 비모달 다이얼로그의 이름을 지정한다", () => {
    const { element, title } = createRoomCard(options);

    expect(element.getAttribute("role")).toBe("dialog");
    expect(element.hasAttribute("aria-modal")).toBe(false);
    expect(title.id).toMatch(/^holdem-p2p-lobby-title-\d+$/u);
    expect(element.getAttribute("aria-labelledby")).toBe(title.id);
    expect(element.contains(title)).toBe(true);
  });

  it("테스트 ID가 같은 카드도 각자의 고유한 제목을 참조한다", () => {
    const first = createRoomCard(options);
    const second = createRoomCard(options);

    expect(first.title.id).not.toBe(second.title.id);
    for (const card of [first, second]) {
      expect(card.element.getAttribute("aria-labelledby")).toBe(card.title.id);
    }
  });

  it("닫기 버튼의 클릭은 신호를 중단하기 전까지만 전달한다", () => {
    const controller = new AbortController();
    const onClose = vi.fn<() => void>();
    const { element, closeButton } = createRoomCard({
      ...options,
      onClose,
      signal: controller.signal,
    });

    expect(element.querySelector('[data-testid="holdem-p2p-close"]')).toBe(closeButton);
    expect(closeButton.textContent).toBe(options.closeLabel);
    closeButton.click();
    expect(onClose).toHaveBeenCalledExactlyOnceWith();
    controller.abort();
    closeButton.click();
    expect(onClose).toHaveBeenCalledOnce();
  });
});
