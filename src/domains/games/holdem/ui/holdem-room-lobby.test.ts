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
  const lobby = new HoldemRoomLobby({
    callbacks,
    signal: controller.signal,
    cardClassName: "",
    titleClassName: "",
    rowClassName: "",
  });
  lobby.render(state, labels);

  function button(id: string) {
    const node = lobby.element.querySelector(`[data-testid="holdem-${id}"]`);

    if (!(node instanceof HTMLButtonElement)) {
      throw new Error(`버튼을 찾을 수 없습니다. ${id}`);
    }

    return node;
  }

  return { lobby, callbacks, button };
}

describe("HoldemRoomLobby", () => {
  it("방 코드와 참가자별 배지를 표시하고 나간 참가자를 목록에서 지운다", () => {
    const { lobby } = createLobby();
    const card = lobby.element;
    const seats = card.querySelector('[data-testid="holdem-lobby-seats"]');

    expect(card.dataset.testid).toBe("holdem-p2p-room");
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
