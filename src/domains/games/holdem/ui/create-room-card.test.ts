// @vitest-environment happy-dom
// cspell:words labelledby
import { describe, expect, it, onTestFinished, vi } from "vitest";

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
    const { element, header } = createRoomCard(options);

    expect(element.getAttribute("role")).toBe("dialog");
    expect(element.hasAttribute("aria-modal")).toBe(false);
    expect(header.title.id).toMatch(/^holdem-p2p-lobby-title-\d+$/u);
    expect(element.getAttribute("aria-labelledby")).toBe(header.title.id);
    expect(element.contains(header.element)).toBe(true);
    expect(header.element.contains(header.title)).toBe(true);
  });

  it("테스트 ID가 같은 카드도 각자의 고유한 제목을 참조한다", () => {
    const first = createRoomCard(options);
    const second = createRoomCard(options);

    expect(first.header.title.id).not.toBe(second.header.title.id);
    for (const card of [first, second]) {
      expect(card.element.getAttribute("aria-labelledby")).toBe(card.header.title.id);
    }
  });

  it("닫기 버튼의 이름과 툴팁을 바꿔도 같은 아이콘을 유지한다", () => {
    const { header } = createRoomCard(options);
    const { closeButton } = header;
    const icon = closeButton.querySelector("svg");

    expect(icon).toBeInstanceOf(SVGSVGElement);
    expect(closeButton.getAttribute("aria-label")).toBe(options.closeLabel);
    expect(closeButton.title).toBe(options.closeLabel);

    header.setCloseLabel("Close");

    expect(closeButton.getAttribute("aria-label")).toBe("Close");
    expect(closeButton.title).toBe("Close");
    expect(closeButton.querySelector("svg")).toBe(icon);
  });

  it("닫기 버튼의 클릭은 신호를 중단하기 전까지만 전달한다", () => {
    const controller = new AbortController();
    onTestFinished(() => controller.abort());
    const onClose = vi.fn<() => void>();
    const { element, header } = createRoomCard({
      ...options,
      onClose,
      signal: controller.signal,
    });

    expect(element.querySelector('[data-testid="holdem-p2p-close"]')).toBe(header.closeButton);
    header.closeButton.click();
    expect(onClose).toHaveBeenCalledExactlyOnceWith();
    controller.abort();
    header.closeButton.click();
    expect(onClose).toHaveBeenCalledOnce();
  });
});
