// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { createRoomCard } from "./create-room-card.ts";

describe("createRoomCard", () => {
  it("별도 역할이 없는 단일 열 section에 방 제목을 붙인다", () => {
    const { element, title } = createRoomCard({ testId: "p2p-lobby" });

    expect(element.tagName).toBe("SECTION");
    expect(element.hasAttribute("role")).toBe(false);
    expect(element.classList).toContain("w-[min(100%,32rem)]");
    expect(element.classList).toContain("grid-cols-1");
    expect(element.querySelector("h2.holdem-p2p-title")).toBe(title);
  });
});
