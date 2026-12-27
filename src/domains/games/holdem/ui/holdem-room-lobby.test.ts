// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { getHoldemLabels } from "./get-holdem-labels.ts";
import { HoldemRoomLobby, type HoldemRoomLobbyState } from "./holdem-room-lobby.ts";

const labels = getHoldemLabels("en").p2p;
const state: HoldemRoomLobbyState = {
  roomCode: "PLAY23",
  inviteUrl: "https://example.com/holdem?room=PLAY23",
  isHost: false,
  seats: [
    { id: "host", name: "Alice", kind: "human", isHost: true },
    { id: "guest", name: "Bob", kind: "human", isHost: false },
    { id: "bot", name: "Bot", kind: "bot", isHost: false },
  ],
  selfPeerId: "guest",
  canAddBot: false,
  canRemoveBot: false,
  canStartMatch: false,
  status: "",
};

/** 로비 카드만 만들어 각 테스트가 끝나면 버튼 리스너를 해제합니다. */
function createLobby() {
  const controller = new AbortController();
  onTestFinished(() => controller.abort());
  const callbacks = {
    onAddBot: vi.fn<() => void>(),
    onRemoveBot: vi.fn<() => void>(),
    onStartMatch: vi.fn<() => void>(),
    onLeaveRoom: vi.fn<() => void>(),
    onCopyInvite: vi.fn<() => void>(),
  };
  const lobby = new HoldemRoomLobby({ callbacks, signal: controller.signal });
  lobby.render(state, labels);

  function button(id: string) {
    const node = lobby.element.querySelector(`[data-testid="holdem-${id}"]`);

    if (!(node instanceof HTMLButtonElement)) {
      throw new Error(`버튼을 찾을 수 없습니다. ${id}`);
    }

    return node;
  }

  function inviteSvg() {
    const svg = lobby.element.querySelector('[data-testid="holdem-invite-qr-svg"]');

    if (!(svg instanceof SVGElement)) {
      throw new Error("초대 QR 코드를 찾을 수 없습니다.");
    }

    return svg;
  }

  return { lobby, callbacks, button, inviteSvg };
}

describe("HoldemRoomLobby", () => {
  it("로비 카드와 초대 행에 공통 스타일을 적용하고 방 제목과 좌석 제목을 구분한다", () => {
    const { lobby, button } = createLobby();
    const card = lobby.element;
    const title = card.querySelector("h2.holdem-p2p-title");
    const heading = card.querySelector(".holdem-p2p-heading");

    expect(card.dataset.testid).toBe("holdem-p2p-room");
    expect([...card.classList]).toEqual(
      expect.arrayContaining([
        "holdem-p2p-card",
        "bg-elevated",
        "w-[min(100%,32rem)]",
        "grid-cols-1",
        "shadow-modal",
      ]),
    );
    expect(card.firstElementChild).toBe(title);
    expect(title?.textContent).toBe(labels.roomCode);
    expect(title?.classList).toContain("text-xl");
    expect(button("lobby-copy").parentElement?.classList).toContain("holdem-p2p-row");
    expect(heading?.textContent).toBe(labels.seatsHeading);
    expect(heading?.classList).toContain("text-sm");
    expect(heading?.classList).toContain("leading-snug");
    expect(heading?.classList).toContain("font-bold");
  });

  it("초대 행과 좌석 제목 사이에 QR 코드와 스캔 안내를 표시한다", () => {
    const { lobby, button, inviteSvg } = createLobby();
    const qr = lobby.element.querySelector<HTMLElement>('figure[data-testid="holdem-invite-qr"]');
    const heading = lobby.element.querySelector(".holdem-p2p-heading");

    expect(qr?.hidden).toBe(false);
    expect(button("lobby-copy").parentElement?.nextElementSibling).toBe(qr);
    expect(heading?.previousElementSibling).toBe(qr);
    expect(qr?.querySelector("svg")).toBe(inviteSvg());
    expect(inviteSvg().getAttribute("aria-label")).toBe(labels.inviteQrLabel);
    expect(qr?.querySelector("figcaption")?.textContent).toBe(labels.inviteQrHint);
  });

  it("좌석을 갱신하거나 같은 초대 링크를 다시 설정하면 기존 SVG를 유지한다", () => {
    const { lobby, inviteSvg } = createLobby();
    const svg = inviteSvg();

    lobby.render({ ...state, seats: state.seats.slice(0, 1) }, labels);
    expect(inviteSvg()).toBe(svg);
    lobby.setInviteUrl(state.inviteUrl);
    expect(inviteSvg()).toBe(svg);
    lobby.setInviteUrl(`  ${state.inviteUrl}  `);
    expect(inviteSvg()).toBe(svg);
  });

  it.each(["https://example.com/ko/holdem?room=PLAY23", "https://example.com/holdem?room=ROOM99"])(
    "초대 링크가 %s로 바뀌면 새 SVG에 다른 QR 패턴을 표시한다",
    (url) => {
      const { lobby, inviteSvg } = createLobby();
      const svg = inviteSvg();
      const path = svg.querySelector("path")?.getAttribute("d");

      lobby.setInviteUrl(url);

      const updated = inviteSvg();
      const updatedPath = updated.querySelector("path")?.getAttribute("d");
      expect(updated).not.toBe(svg);
      expect(path).toMatch(/\S/u);
      expect(updatedPath).toMatch(/\S/u);
      expect(updatedPath).not.toBe(path);
    },
  );

  it("QR 생성에 실패한 뒤 같은 링크를 다시 받으면 생성을 재시도한다", () => {
    const { lobby, inviteSvg } = createLobby();
    const slot = inviteSvg().parentElement;
    const url = "https://example.com/holdem?room=ROOM99";
    const create = vi.spyOn(document, "createElementNS").mockImplementationOnce(() => {
      throw new Error("SVG 생성 실패");
    });
    onTestFinished(() => create.mockRestore());

    lobby.setInviteUrl(url);
    expect(slot?.childElementCount).toBe(0);

    lobby.setInviteUrl(url);
    expect(slot?.firstElementChild).toBe(inviteSvg());
  });

  it("언어를 바꾸면 기존 SVG의 접근성 이름과 스캔 안내를 번역한다", () => {
    const { lobby, inviteSvg } = createLobby();
    const svg = inviteSvg();
    const ko = getHoldemLabels("ko").p2p;

    lobby.setLocale(ko);

    expect(inviteSvg()).toBe(svg);
    expect(svg.getAttribute("aria-label")).toBe(ko.inviteQrLabel);
    expect(lobby.element.querySelector("figcaption")?.textContent).toBe(ko.inviteQrHint);
  });

  it("초대 링크를 지우면 QR 영역을 숨기고 SVG 슬롯을 비운다", () => {
    const { lobby, inviteSvg } = createLobby();
    const qr = lobby.element.querySelector<HTMLElement>('[data-testid="holdem-invite-qr"]');
    const slot = inviteSvg().parentElement;

    lobby.setInviteUrl("");

    expect(qr?.hidden).toBe(true);
    expect(slot?.childNodes).toHaveLength(0);
  });

  it("방 코드와 참가자별 배지를 표시하고 나간 참가자를 목록에서 지운다", () => {
    const { lobby } = createLobby();
    const card = lobby.element;
    const seats = card.querySelector('[data-testid="holdem-lobby-seats"]');

    expect(card.querySelector('[data-testid="holdem-lobby-room-code"]')?.textContent).toBe(
      state.roomCode,
    );
    expect(Array.from(card.querySelectorAll("li"), (seat) => seat.textContent)).toEqual([
      `Alice${labels.roleHost}`,
      `Bob${labels.youBadge}`,
      `Bot${labels.botBadge}`,
    ]);

    lobby.render(
      { ...state, seats: state.seats.slice(0, 1), selfPeerId: "host", isHost: true },
      labels,
    );

    expect(seats?.children).toHaveLength(1);
    expect(seats?.textContent).toBe(`Alice${labels.roleHost}${labels.youBadge}`);
  });

  it("게스트에게는 복사와 나가기만 제공하고 호스트 권한이 생기면 허용된 동작만 실행한다", () => {
    const { lobby, callbacks, button } = createLobby();
    const add = button("add-bot");
    const remove = button("remove-bot");
    const start = button("start-match");

    for (const control of [add, remove, start]) {
      expect(control.hidden).toBe(true);
    }

    button("lobby-copy").click();
    button("lobby-leave").click();
    expect(callbacks.onCopyInvite).toHaveBeenCalledExactlyOnceWith();
    expect(callbacks.onLeaveRoom).toHaveBeenCalledExactlyOnceWith();

    const host = { ...state, isHost: true, selfPeerId: "host", canAddBot: true };
    lobby.render(host, labels);

    for (const control of [add, remove, start]) {
      expect(control.hidden).toBe(false);
      control.click();
    }

    expect(callbacks.onAddBot).toHaveBeenCalledExactlyOnceWith();
    expect(callbacks.onRemoveBot).not.toHaveBeenCalled();
    expect(callbacks.onStartMatch).not.toHaveBeenCalled();

    lobby.render({ ...host, canAddBot: false, canRemoveBot: true, canStartMatch: true }, labels);
    add.click();
    remove.click();
    start.click();
    expect(callbacks.onAddBot).toHaveBeenCalledOnce();
    expect(callbacks.onRemoveBot).toHaveBeenCalledExactlyOnceWith();
    expect(callbacks.onStartMatch).toHaveBeenCalledExactlyOnceWith();
  });

  it("복사 버튼 앞에 같은 초대 입력란을 복원하고 언어를 바꿔도 위치를 유지한다", () => {
    const { lobby, button } = createLobby();
    const field = document.createElement("label");
    const bar = document.createElement("div");
    const copy = button("lobby-copy");
    const row = copy.parentElement;
    const ko = getHoldemLabels("ko").p2p;
    expect(copy.textContent).toBe(labels.copyInvite);
    lobby.attachInviteField(field);
    bar.append(field);

    lobby.attachInviteField(field);
    lobby.setLocale(ko);
    lobby.setCopyLabel(ko.copied);

    expect(row?.firstElementChild).toBe(field);
    expect(field.nextElementSibling).toBe(copy);
    expect(copy.textContent).toBe(ko.copied);
    expect(
      Array.from(lobby.element.querySelectorAll(".holdem-p2p-tag"), (tag) => tag.textContent),
    ).toEqual([ko.roleHost, ko.youBadge, ko.botBadge]);
    expect(lobby.element.querySelector("h2")?.textContent).toBe(ko.roomCode);
    expect(button("lobby-leave").textContent).toBe(ko.leaveRoom);
    expect(button("add-bot").textContent).toBe(ko.addBot);
    expect(button("remove-bot").textContent).toBe(ko.removeBot);
    expect(button("start-match").textContent).toBe(ko.startMatch);
  });
});
