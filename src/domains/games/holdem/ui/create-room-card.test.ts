// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { createRoomCard } from "./create-room-card.ts";

describe("createRoomCard", () => {
  it("방 카드에 테스트 ID 접두사와 공통 표면 스타일을 적용한다", () => {
    const { element } = createRoomCard({ testId: "p2p-lobby" });

    expect(element.tagName).toBe("SECTION");
    expect(element.getAttribute("data-testid")).toBe("holdem-p2p-lobby");
    expect([...element.classList]).toEqual(
      expect.arrayContaining([
        "holdem-p2p-card",
        "rounded-2xl",
        "bg-elevated",
        "w-[min(100%,32rem)]",
        "grid-cols-1",
        "shadow-modal",
      ]),
    );
  });

  it("공통 제목 스타일을 적용한 h2를 카드의 첫 자식으로 붙여 반환한다", () => {
    const { element, title } = createRoomCard({ testId: "p2p-lobby" });

    expect(element.firstChild).toBe(title);
    expect(title.tagName).toBe("H2");
    expect([...title.classList]).toEqual(
      expect.arrayContaining(["holdem-p2p-title", "text-xl", "leading-[1.32]"]),
    );
  });

  it("카드의 기본 클래스 뒤에 추가 클래스를 붙인다", () => {
    const { element } = createRoomCard({ testId: "p2p-lobby", className: "mx-auto text-center" });

    expect(element.classList).toContain("holdem-p2p-card");
    expect(element.className).toMatch(/ mx-auto text-center$/);
  });
});
