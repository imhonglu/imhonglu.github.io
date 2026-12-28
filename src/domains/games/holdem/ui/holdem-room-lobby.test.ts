// @vitest-environment happy-dom
// cspell:words labelledby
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
function createLobby(isRulesOpen?: () => boolean) {
  const controller = new AbortController();
  onTestFinished(() => controller.abort());
  const callbacks = {
    onAddBot: vi.fn<() => void>(),
    onRemoveBot: vi.fn<() => void>(),
    onStartMatch: vi.fn<() => void>(),
    onLeaveRoom: vi.fn<() => void>(),
    onCopyInvite: vi.fn<() => void>(),
  };
  const onCloseToSolo = vi.fn<() => void>();
  const lobby = new HoldemRoomLobby({
    callbacks,
    signal: controller.signal,
    onCloseToSolo,
    isRulesOpen,
  });
  document.body.append(lobby.element);
  onTestFinished(() => lobby.element.remove());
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

  return { lobby, callbacks, onCloseToSolo, button, inviteSvg };
}

describe("HoldemRoomLobby", () => {
  it("로비 카드와 초대 행에 공통 스타일을 적용하고 방 제목과 좌석 제목을 구분한다", () => {
    const { lobby, button } = createLobby();
    const card = lobby.element;
    const title = card.querySelector("h2.holdem-p2p-title");
    const code = card.querySelector(".holdem-p2p-code");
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
    expect(card.firstElementChild).toBe(title?.closest("header"));
    expect(lobby.closeButton).toBe(button("p2p-close"));
    expect(lobby.closeButton.getAttribute("aria-label")).toBe(labels.close);
    const icon = lobby.closeButton.querySelector('svg[aria-hidden="true"]');
    expect(icon).toBeInstanceOf(SVGElement);
    expect(title?.textContent).toBe(labels.lobbyTitle);
    expect(title?.classList).toContain("text-xl");
    expect(code?.previousElementSibling?.textContent).toBe(labels.roomCode);
    expect(code?.previousElementSibling?.classList).toContain("text-xs");
    expect(button("lobby-copy").parentElement?.classList).toContain("holdem-p2p-row");
    expect(heading?.textContent).toBe(labels.seatsHeading);
    expect(heading?.classList).toContain("text-sm");
    expect(heading?.classList).toContain("leading-snug");
    expect(heading?.classList).toContain("font-bold");
    expect(heading?.nextElementSibling).toBe(card.querySelector(".holdem-p2p-seats"));
    expect(heading?.parentElement?.classList).toContain("gap-2");

    const ko = getHoldemLabels("ko").p2p;
    lobby.setLocale(ko);
    expect(lobby.closeButton.getAttribute("aria-label")).toBe(ko.close);
    expect(lobby.closeButton.title).toBe(ko.close);
    expect(lobby.closeButton.querySelector('svg[aria-hidden="true"]')).toBe(icon);
    expect(title?.textContent).toBe(ko.lobbyTitle);
    expect(code?.previousElementSibling?.textContent).toBe(ko.roomCode);
  });

  it("호스트가 해산을 요청하면 헤더 아래에 확인창을 열고 언어와 좌석이 바뀌어도 유지한다", () => {
    const { lobby, button, onCloseToSolo } = createLobby();
    const host = { ...state, isHost: true, selfPeerId: "host" };
    lobby.render(host, labels);
    const banner = lobby.element.querySelector<HTMLElement>(
      '[data-testid="holdem-p2p-disband-confirm"]',
    );
    const message = banner?.querySelector("p");
    const confirm = button("p2p-disband-confirm-action");
    const cancel = button("p2p-disband-cancel");
    expect(banner?.hidden).toBe(true);
    expect(banner?.getAttribute("role")).toBe("group");
    expect(banner?.getAttribute("aria-labelledby")).toBe(message?.id);
    expect(banner?.previousElementSibling).toBe(lobby.element.firstElementChild);
    expect(banner?.nextElementSibling).toBe(
      lobby.element.querySelector('[data-testid="holdem-lobby-room-code"]')?.parentElement,
    );
    expect(cancel.nextElementSibling).toBe(confirm);
    expect(cancel.classList).toContain("bg-elevated");
    expect(confirm.classList).toContain("bg-danger");
    expect(cancel.parentElement?.classList).toContain("justify-end");
    expect(cancel.parentElement?.classList).toContain("max-sm:*:flex-1");

    lobby.closeButton.click();
    expect(lobby.isDisbandConfirmOpen()).toBe(true);
    expect(banner?.hidden).toBe(false);
    expect(message?.textContent).toBe(labels.disbandConfirmMessage);
    expect(confirm.textContent).toBe(labels.disbandConfirmAction);
    expect(cancel.textContent).toBe(labels.disbandCancelAction);
    expect(document.activeElement).toBe(cancel);

    const ko = getHoldemLabels("ko").p2p;
    confirm.focus();
    lobby.render({ ...host, seats: host.seats.slice(0, 1) }, labels);
    lobby.setLocale(ko);
    expect(lobby.closeButton.getAttribute("aria-label")).toBe(ko.close);
    expect(message?.textContent).toBe(ko.disbandConfirmMessage);
    expect(confirm.textContent).toBe(ko.disbandConfirmAction);
    expect(cancel.textContent).toBe(ko.disbandCancelAction);
    expect(banner?.hidden).toBe(false);
    expect(document.activeElement).toBe(confirm);
    expect(onCloseToSolo).not.toHaveBeenCalled();

    confirm.click();
    expect(lobby.isDisbandConfirmOpen()).toBe(false);
    expect(banner?.hidden).toBe(true);
    expect(onCloseToSolo).toHaveBeenCalledExactlyOnceWith();
  });

  it("호스트가 방 나가기를 선택한 뒤 언어를 바꿔도 설정으로 돌아가는 해산 요청을 유지한다", () => {
    const { lobby, callbacks, button, onCloseToSolo } = createLobby();
    const ko = getHoldemLabels("ko").p2p;
    lobby.render({ ...state, isHost: true }, labels);
    const message = lobby.element.querySelector('[role="group"] p');

    button("lobby-leave").click();
    expect(lobby.isDisbandConfirmOpen()).toBe(true);
    expect(message?.textContent).toBe(labels.disbandLeaveMessage);
    lobby.setLocale(ko);
    expect(message?.textContent).toBe(ko.disbandLeaveMessage);
    expect(callbacks.onLeaveRoom).not.toHaveBeenCalled();

    button("p2p-disband-confirm-action").click();
    expect(lobby.isDisbandConfirmOpen()).toBe(false);
    expect(callbacks.onLeaveRoom).toHaveBeenCalledExactlyOnceWith();
    expect(onCloseToSolo).not.toHaveBeenCalled();
  });

  it.each(["lobby-leave", "p2p-close"])(
    "%s로 해산 확인창을 열고 취소하면 같은 버튼으로 포커스를 돌린다",
    (id) => {
      const { lobby, button } = createLobby();
      lobby.render({ ...state, isHost: true }, labels);
      const trigger = button(id);
      button("lobby-copy").focus();
      trigger.click();
      const cancel = button("p2p-disband-cancel");
      expect(document.activeElement).toBe(cancel);

      cancel.click();

      expect(document.activeElement).toBe(trigger);
    },
  );

  it("확인창 안에서 목적지를 바꿔도 처음 포커스가 있던 외부 버튼으로 돌아간다", () => {
    const { lobby, button } = createLobby();
    lobby.render({ ...state, isHost: true }, labels);
    const copy = button("lobby-copy");
    copy.focus();
    lobby.requestClose();
    expect(document.activeElement).toBe(button("p2p-disband-cancel"));

    lobby.requestClose("setup");
    lobby.dismissDisbandConfirm();

    expect(document.activeElement).toBe(copy);
  });

  it("해산 확인을 초기화한 뒤에는 이전 요청의 버튼으로 포커스를 옮기지 않는다", () => {
    const { lobby, button } = createLobby();
    lobby.render({ ...state, isHost: true }, labels);
    button("lobby-leave").click();
    lobby.resetDisbandConfirm();

    lobby.requestClose("solo", null);
    button("p2p-disband-cancel").click();

    expect(document.activeElement).toBe(lobby.closeButton);
  });

  it.each(["hidden", "disabled", "removed"])(
    "해산을 요청한 버튼이 %s 상태면 취소 시 닫기 버튼으로 포커스를 돌린다",
    (condition) => {
      const { lobby, button } = createLobby();
      lobby.render({ ...state, isHost: true }, labels);
      const leave = button("lobby-leave");
      leave.click();

      if (condition === "removed") {
        leave.remove();
      } else if (condition === "hidden") {
        leave.hidden = true;
      } else {
        leave.disabled = true;
      }

      button("p2p-disband-cancel").click();
      expect(document.activeElement).toBe(lobby.closeButton);
    },
  );

  it("두 로비가 각각 고유한 제목과 해산 메시지를 참조한다", () => {
    const ids = new Set<string>();
    for (const { lobby } of [createLobby(), createLobby()]) {
      const banner = lobby.element.querySelector('[role="group"]');
      const title = lobby.element.querySelector("h2");
      const message = banner?.querySelector("p");
      if (!title || !message) {
        throw new Error("로비 제목이나 해산 메시지를 찾을 수 없습니다.");
      }

      expect(lobby.element.getAttribute("aria-labelledby")).toBe(title.id);
      expect(banner?.getAttribute("aria-labelledby")).toBe(message.id);
      ids.add(title.id);
      ids.add(message.id);
    }
    expect(ids.size).toBe(4);
  });

  it.each(["p2p-disband-cancel", "p2p-disband-confirm-action"])(
    "%s에 포커스가 있을 때 호스트 권한을 잃으면 닫기 버튼으로 포커스를 복원한다",
    (id) => {
      const { lobby, button } = createLobby();
      lobby.render({ ...state, isHost: true }, labels);
      lobby.requestClose();
      button(id).focus();
      expect(document.activeElement).toBe(button(id));

      lobby.render(state, labels);

      expect(lobby.isDisbandConfirmOpen()).toBe(false);
      expect(document.activeElement).toBe(lobby.closeButton);
    },
  );

  it("규칙이 열린 채 호스트 권한을 잃으면 닫기 버튼으로 포커스를 옮기지 않는다", () => {
    const { lobby, button } = createLobby(() => true);
    lobby.render({ ...state, isHost: true }, labels);
    lobby.requestClose();
    const cancel = button("p2p-disband-cancel");
    cancel.focus();
    expect(document.activeElement).toBe(cancel);

    lobby.render(state, labels);

    expect(lobby.isDisbandConfirmOpen()).toBe(false);
    expect(document.activeElement).not.toBe(lobby.closeButton);
  });

  it("게스트로 바뀌면 확인창을 초기화하고 닫기로 바로 솔로 복귀를 요청한다", () => {
    const { lobby, button, onCloseToSolo } = createLobby();
    lobby.render({ ...state, isHost: true }, labels);
    lobby.requestClose();
    expect(lobby.isDisbandConfirmOpen()).toBe(true);
    const copy = button("lobby-copy");
    copy.focus();
    expect(document.activeElement).toBe(copy);
    lobby.render(state, labels);
    expect(lobby.isDisbandConfirmOpen()).toBe(false);
    expect(lobby.element.querySelector('[role="group"]')?.hasAttribute("hidden")).toBe(true);
    expect(document.activeElement).toBe(copy);
    expect(onCloseToSolo).not.toHaveBeenCalled();
    lobby.closeButton.click();
    expect(onCloseToSolo).toHaveBeenCalledExactlyOnceWith();
  });

  it("규칙이 열렸거나 포커스 복원을 생략하면 닫기 버튼으로 이동하지 않는다", () => {
    let isRulesOpen = true;
    const { lobby, button } = createLobby(() => isRulesOpen);
    lobby.render({ ...state, isHost: true }, labels);
    const copy = button("lobby-copy");
    copy.focus();
    lobby.requestClose();
    expect(document.activeElement).toBe(copy);
    lobby.dismissDisbandConfirm();
    expect(document.activeElement).toBe(copy);

    isRulesOpen = false;
    lobby.requestClose();
    copy.focus();
    lobby.dismissDisbandConfirm({ canRestoreFocus: false });
    expect(lobby.isDisbandConfirmOpen()).toBe(false);
    lobby.dismissDisbandConfirm();
    expect(document.activeElement).toBe(copy);
  });

  it("초대 행과 좌석 제목 사이에 QR 코드와 스캔 안내를 표시한다", () => {
    const { lobby, button, inviteSvg } = createLobby();
    const qr = lobby.element.querySelector<HTMLElement>('figure[data-testid="holdem-invite-qr"]');
    const heading = lobby.element.querySelector(".holdem-p2p-heading");

    expect(qr?.hidden).toBe(false);
    expect(button("lobby-copy").parentElement?.nextElementSibling).toBe(qr);
    expect(heading?.parentElement?.previousElementSibling).toBe(qr);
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
    const botRow = add.parentElement;
    expect(botRow?.classList).toContain("grid-cols-2");
    expect(add.nextElementSibling).toBe(remove);
    expect(botRow?.nextElementSibling).toBe(start);
    expect(start.classList).toContain("w-full");
    expect(start.classList).toContain("bg-ink");
    expect(start.nextElementSibling).toBe(button("lobby-leave"));
    expect(botRow?.hidden).toBe(true);

    for (const control of [add, remove, start]) {
      expect(control.hidden).toBe(true);
    }

    button("lobby-copy").click();
    button("lobby-leave").click();
    expect(lobby.isDisbandConfirmOpen()).toBe(false);
    expect(callbacks.onCopyInvite).toHaveBeenCalledExactlyOnceWith();
    expect(callbacks.onLeaveRoom).toHaveBeenCalledExactlyOnceWith();

    const host = { ...state, isHost: true, selfPeerId: "host", canAddBot: true };
    lobby.render(host, labels);
    expect(botRow?.hidden).toBe(false);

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
    expect(lobby.element.querySelector("h2")?.textContent).toBe(ko.lobbyTitle);
    expect(button("lobby-leave").textContent).toBe(ko.leaveRoom);
    expect(button("add-bot").textContent).toBe(ko.addBot);
    expect(button("remove-bot").textContent).toBe(ko.removeBot);
    expect(button("start-match").textContent).toBe(ko.startMatch);
  });
});
