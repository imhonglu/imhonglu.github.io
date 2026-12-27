// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { getHoldemLabels } from "./get-holdem-labels.ts";
import type { HoldemRoomLobbyState } from "./holdem-room-lobby.ts";
import {
  HoldemRoomUi,
  type HoldemRoomUiCallbacks,
  type HoldemRoomUiOptions,
} from "./holdem-room-ui.ts";

const labels = getHoldemLabels("en").p2p;
const roomCode = "PLAY23";
const lobby: HoldemRoomLobbyState = {
  roomCode,
  inviteUrl: "https://example.com/holdem?room=PLAY23",
  isHost: true,
  seats: [
    { id: "host", name: "Alice", kind: "human", isHost: true },
    { id: "bot", name: "Bob", kind: "bot", isHost: false },
  ],
  selfPeerId: "host",
  canAddBot: false,
  canRemoveBot: true,
  canStartMatch: true,
  status: "",
};

function createCallbacks() {
  return {
    onSwitchMode: vi.fn<HoldemRoomUiCallbacks["onSwitchMode"]>(),
    onCreateRoom: vi.fn<() => void>(),
    onJoinRoom: vi.fn<() => void>(),
    onAddBot: vi.fn<() => void>(),
    onRemoveBot: vi.fn<() => void>(),
    onStartMatch: vi.fn<() => void>(),
    onReturnToLobby: vi.fn<() => void>(),
    onLeaveRoom: vi.fn<() => void>(),
    onCopyInvite: vi.fn<() => void>(),
  };
}

/** 테이블 없이도 포커스와 텍스트 선택이 작동하도록 방 UI용 슬롯 두 개만 DOM에 추가합니다. */
function mountRoom(options: Pick<HoldemRoomUiOptions, "initialRoomCode" | "defaultNickname"> = {}) {
  const container = document.createElement("div");
  const toolbarExtra = document.createElement("div");
  const stageOverlay = document.createElement("div");
  container.append(toolbarExtra, stageOverlay);
  document.body.append(container);
  onTestFinished(() => container.remove());

  const callbacks = createCallbacks();
  const ui = new HoldemRoomUi({ toolbarExtra, stageOverlay }, { labels, callbacks, ...options });
  onTestFinished(() => ui.dispose());

  function find(id: string) {
    return container.querySelector(`[data-testid="holdem-${id}"]`);
  }

  function button(id: string) {
    const node = find(id);
    if (node instanceof HTMLButtonElement) {
      return node;
    }
    throw new Error(`Missing button: ${id}`);
  }

  function input(id: string) {
    const node = find(id);
    if (node instanceof HTMLInputElement) {
      return node;
    }
    throw new Error(`Missing input: ${id}`);
  }

  return { ui, callbacks, toolbarExtra, stageOverlay, find, button, input };
}

describe("HoldemRoomUi", () => {
  it("오버레이 초기화에 실패하면 모드 버튼과 리스너를 제거하고 기존 슬롯 내용을 보존한다", () => {
    const toolbarExtra = document.createElement("div");
    const stageOverlay = document.createElement("div");
    const existing = document.createElement("span");
    toolbarExtra.append(existing);
    const callbacks = createCallbacks();
    const failure = new Error("Overlay unavailable");
    const controls: { mode?: HTMLButtonElement | null } = {};
    const replace = vi.spyOn(stageOverlay, "replaceChildren").mockImplementation(() => {
      controls.mode = toolbarExtra.querySelector('[data-testid="holdem-mode-p2p"]');
      throw failure;
    });
    onTestFinished(() => replace.mockRestore());

    expect(() => {
      new HoldemRoomUi({ toolbarExtra, stageOverlay }, { labels, callbacks });
    }).toThrow(failure);

    expect(controls.mode).toBeInstanceOf(HTMLButtonElement);
    expect(toolbarExtra.querySelector('[data-testid="holdem-mode-switch"]')).toBeNull();
    expect(toolbarExtra.firstElementChild).toBe(existing);
    expect(stageOverlay.childElementCount).toBe(0);
    controls.mode?.click();
    expect(callbacks.onSwitchMode).not.toHaveBeenCalled();
  });

  it("기본 닉네임만 미리 채우고 직접 편집하기 전까지 언어에 맞춰 갱신한다", () => {
    const { ui, input, find } = mountRoom({ defaultNickname: "BraveLion482" });
    ui.showSetup();
    const name = input("p2p-nickname");
    expect(name.value).toBe("BraveLion482");
    expect(name.disabled).toBe(false);
    expect(name.readOnly).toBe(false);
    expect(input("room-code-input").value).toBe("");
    expect(find("p2p-diagnostics")).toBeNull();

    ui.setLocale(getHoldemLabels("ko").p2p, "훌륭한사자482");
    expect(name.value).toBe("훌륭한사자482");

    name.value = "";
    name.dispatchEvent(new Event("input"));
    ui.setLocale(labels, "BraveLion482");
    expect(ui.getNickname()).toBe("");
  });

  it("translates setup in place without losing input or focus", () => {
    const { ui, find, button, input, stageOverlay } = mountRoom({ initialRoomCode: roomCode });
    ui.setMode("p2p");
    ui.showSetup();
    const setup = find("p2p-lobby");
    const solo = button("mode-solo");
    const p2p = button("mode-p2p");
    const name = input("p2p-nickname");
    const code = input("room-code-input");
    name.value = " 지민 ";
    name.dispatchEvent(new Event("input"));
    code.value = " abc1 ";
    code.focus();
    const ko = { ...getHoldemLabels("ko").p2p, roomCodePlaceholder: "ROOM42" };

    ui.setLocale(ko, "훌륭한사자482");

    expect(stageOverlay.firstElementChild).toBe(setup);
    expect(setup?.classList).toContain("w-[min(100%,32rem)]");
    expect(setup?.classList).toContain("grid-cols-1");
    expect(find("mode-switch")?.getAttribute("aria-label")).toBe(ko.modeSwitch);
    expect(button("mode-solo")).toBe(solo);
    expect(button("mode-p2p")).toBe(p2p);
    expect(solo.textContent).toBe(ko.soloMode);
    expect(p2p.textContent).toBe(ko.p2pMode);
    expect(p2p.getAttribute("aria-pressed")).toBe("true");
    const title = setup?.querySelector("h2");
    expect(title?.textContent).toBe(ko.title);
    expect(title?.classList).toContain("text-xl");
    expect(title?.classList).toContain("leading-[1.32]");
    const subtitle = setup?.querySelector(".holdem-p2p-subtitle");
    expect(subtitle?.textContent).toBe(ko.subtitle);
    expect(subtitle?.classList).toContain("break-keep");
    expect(setup?.querySelector(".holdem-p2p-notice")?.textContent).toBe(ko.trustNotice);
    expect(input("p2p-nickname").value).toBe(" 지민 ");
    expect(name.closest("label")?.textContent).toBe(ko.nickname);
    expect(name.placeholder).toBe(ko.nicknamePlaceholder);
    expect(button("create-room").textContent).toBe(ko.createRoom);
    expect(input("room-code-input").value).toBe(" abc1 ");
    expect(document.activeElement).toBe(code);
    expect(code.closest("label")?.textContent).toBe(ko.roomCode);
    expect(code.placeholder).toBe(ko.roomCodePlaceholder);
    expect(button("join-room").parentElement?.classList).toContain("holdem-p2p-row");
    expect(button("join-room").textContent).toBe(ko.joinRoom);
  });

  it("로비의 초대 링크가 바뀌면 입력값과 QR 패턴을 함께 갱신한다", () => {
    const { ui, find, input } = mountRoom();
    ui.showRoom(lobby);
    const qr = find("invite-qr");
    const svg = find("invite-qr-svg");
    const path = svg?.querySelector("path")?.getAttribute("d");
    expect(find("p2p-room")?.contains(qr)).toBe(true);
    expect(qr?.hasAttribute("hidden")).toBe(false);
    expect(qr?.querySelector("svg")).toBe(svg);
    expect(path).toMatch(/\S/u);
    expect(input("invite-url").value).toBe(lobby.inviteUrl);

    const url = "https://example.com/ko/holdem?room=PLAY23";
    ui.setInviteUrl(url);

    const updatedPath = find("invite-qr-svg")?.querySelector("path")?.getAttribute("d");
    expect(input("invite-url").value).toBe(url);
    expect(updatedPath).toMatch(/\S/u);
    expect(updatedPath).not.toBe(path);
  });

  it.each(["경기 중", "연결 중", "연결 실패 후"])(
    "%s에는 복사할 링크만 바꾸고 로비로 돌아오면 새 방의 QR 코드를 표시한다",
    (phase) => {
      const { ui, find, input } = mountRoom();
      ui.showRoom(lobby);
      const svg = find("invite-qr-svg");
      const slot = svg?.parentElement;
      const path = svg?.querySelector("path")?.getAttribute("d");
      expect(path).toMatch(/\S/u);

      if (phase === "경기 중") {
        ui.showLiveBar(lobby);
      } else if (phase === "연결 중") {
        ui.showSetup({ isConnecting: true });
      } else {
        ui.showSetup({ alert: labels.connectFailed });
      }

      expect(slot?.isConnected).toBe(false);
      const previous = slot?.firstElementChild;
      const count = slot?.childElementCount;
      const inviteUrl = "https://example.com/holdem?room=ROOM99";
      ui.setInviteUrl(inviteUrl);

      expect(ui.getInviteUrl()).toBe(inviteUrl);
      expect(slot?.firstElementChild).toBe(previous);
      expect(slot?.childElementCount).toBe(count);
      expect(svg?.querySelector("path")?.getAttribute("d")).toBe(path);

      ui.showRoom({ ...lobby, roomCode: "ROOM99", inviteUrl });
      const updatedPath = find("invite-qr-svg")?.querySelector("path")?.getAttribute("d");
      expect(input("invite-url").value).toBe(inviteUrl);
      expect(updatedPath).toMatch(/\S/u);
      expect(updatedPath).not.toBe(path);
    },
  );

  it("translates room, live and recovery controls while retaining copy and badge state", () => {
    const { ui, find, button, input } = mountRoom();
    const ko = getHoldemLabels("ko").p2p;
    ui.showRoom(lobby);
    ui.setCopied(true);
    ui.setLocale(ko);

    expect(find("p2p-room")?.querySelector("h2")?.textContent).toBe(ko.roomCode);
    expect(find("room-badge")?.textContent).toBe("호스트 / PLAY23");
    expect(input("invite-url").closest("label")?.textContent).toBe(ko.inviteUrl);
    expect(find("invite-qr-svg")?.getAttribute("aria-label")).toBe(ko.inviteQrLabel);
    expect(find("invite-qr")?.querySelector("figcaption")?.textContent).toBe(ko.inviteQrHint);
    expect(button("copy-invite").textContent).toBe(ko.copied);
    expect(button("lobby-copy").textContent).toBe(ko.copied);
    expect(find("p2p-room")?.querySelector(".holdem-p2p-heading")?.textContent).toBe(
      ko.seatsHeading,
    );
    expect(button("add-bot").textContent).toBe(ko.addBot);
    expect(button("remove-bot").textContent).toBe(ko.removeBot);
    expect(button("start-match").textContent).toBe(ko.startMatch);
    expect(button("lobby-leave").textContent).toBe(ko.leaveRoom);
    expect(find("p2p-diagnostics")).toBeNull();

    ui.setCopied(false);
    ui.showLiveBar({ roomCode, isHost: false });
    ui.setLocale(labels);
    expect(ui.isOverlayOpen()).toBe(false);
    expect(find("room-badge")?.textContent).toBe("Guest / PLAY23");
    expect(button("copy-invite").textContent).toBe(labels.copyInvite);
    expect(button("return-lobby").textContent).toBe(labels.returnToLobby);
    expect(button("leave-room").textContent).toBe(labels.leaveRoom);

    ui.showEnded("");
    ui.setLocale(ko);
    expect(find("p2p-ended")?.classList).toContain("w-[min(100%,32rem)]");
    expect(find("p2p-ended")?.classList).toContain("grid-cols-1");
    expect(find("p2p-ended")?.querySelector("h2")?.textContent).toBe(ko.title);
    expect(button("back-setup").textContent).toBe(ko.backToSetup);
    expect(button("back-solo").textContent).toBe(ko.backToSolo);
  });

  it("reports mode requests and reflects the controller's selected mode", () => {
    const { ui, callbacks, toolbarExtra, find, button } = mountRoom();
    const modes = find("mode-switch");
    expect(toolbarExtra.firstElementChild).toBe(modes);
    expect(modes?.getAttribute("role")).toBe("group");
    expect(modes?.getAttribute("aria-label")).toBe(labels.modeSwitch);
    const solo = button("mode-solo");
    const p2p = button("mode-p2p");
    expect(solo.getAttribute("aria-pressed")).toBe("true");
    expect(p2p.getAttribute("aria-pressed")).toBe("false");
    expect(ui.isOverlayOpen()).toBe(false);

    p2p.click();
    expect(callbacks.onSwitchMode).toHaveBeenCalledWith("p2p");
    expect(solo.getAttribute("aria-pressed")).toBe("true");
    expect(p2p.getAttribute("aria-pressed")).toBe("false");

    ui.setMode("p2p");
    ui.showSetup();
    expect(solo.getAttribute("aria-pressed")).toBe("false");
    expect(p2p.getAttribute("aria-pressed")).toBe("true");

    solo.click();
    expect(callbacks.onSwitchMode).toHaveBeenLastCalledWith("solo");
    expect(solo.getAttribute("aria-pressed")).toBe("false");
    expect(p2p.getAttribute("aria-pressed")).toBe("true");

    ui.setMode("solo");
    expect(solo.getAttribute("aria-pressed")).toBe("true");
    expect(p2p.getAttribute("aria-pressed")).toBe("false");
    expect(ui.isOverlayOpen()).toBe(false);
  });

  it("prefills an invitation and submits only a non-composing Enter from the code input", () => {
    const { ui, callbacks, button, input } = mountRoom({ initialRoomCode: roomCode });
    ui.showSetup();
    const name = input("p2p-nickname");
    const code = input("room-code-input");
    expect(name.maxLength).toBe(24);
    expect(code.value).toBe(roomCode);
    name.value = "지민";
    code.value = " play23 ";
    expect(ui.getNickname()).toBe("지민");
    expect(ui.getRoomCodeInput()).toBe(" play23 ");
    button("create-room").click();
    expect(callbacks.onCreateRoom).toHaveBeenCalledOnce();

    const composing = new KeyboardEvent("keydown", {
      key: "Enter",
      isComposing: true,
      cancelable: true,
    });
    code.dispatchEvent(composing);
    code.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(composing.defaultPrevented).toBe(false);
    expect(callbacks.onJoinRoom).not.toHaveBeenCalled();

    const enter = new KeyboardEvent("keydown", { key: "Enter", cancelable: true });
    code.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(callbacks.onJoinRoom).toHaveBeenCalledOnce();
  });

  it("locks setup during connection and restores the form after a failure", () => {
    const { ui, callbacks, toolbarExtra, stageOverlay, button, input, find } = mountRoom();
    ui.showSetup({ isConnecting: true });
    const controls = [
      input("p2p-nickname"),
      input("room-code-input"),
      button("create-room"),
      button("join-room"),
    ];
    expect(ui.isOverlayOpen()).toBe(true);
    expect(stageOverlay.firstElementChild).toBe(find("p2p-lobby"));
    expect(stageOverlay.querySelector('[role="status"]')?.textContent).toBe(labels.connecting);
    expect(controls.every((control) => control.disabled)).toBe(true);
    expect(toolbarExtra.querySelector(".holdem-p2p-bar")?.children).toHaveLength(1);
    input("room-code-input").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(callbacks.onJoinRoom).not.toHaveBeenCalled();
    button("leave-room").click();
    expect(callbacks.onLeaveRoom).toHaveBeenCalledOnce();

    ui.showSetup({ alert: labels.connectFailed });
    expect(controls.every((control) => !control.disabled)).toBe(true);
    expect(stageOverlay.querySelector('[role="status"]')?.textContent).toBe("");
    expect(stageOverlay.querySelector('[role="alert"]')?.textContent).toBe(labels.connectFailed);
    expect(toolbarExtra.querySelector(".holdem-p2p-bar")).toBeNull();
  });

  it("updates seats, host permissions and lobby messages in place", () => {
    const { ui, callbacks, stageOverlay, find, button } = mountRoom();
    ui.showSetup();
    ui.showRoom({
      ...lobby,
      seats: lobby.seats.slice(0, 1),
      canAddBot: true,
      canRemoveBot: false,
      canStartMatch: false,
      status: labels.needMorePlayers,
      alert: labels.relayWarning,
    });
    expect(find("p2p-lobby")).toBeNull();
    expect(stageOverlay.firstElementChild).toBe(find("p2p-room"));
    expect(find("room-badge")?.textContent).toBe("Host / PLAY23");
    expect(find("lobby-room-code")?.textContent).toBe(roomCode);
    expect(stageOverlay.querySelector('[role="status"]')?.textContent).toBe(labels.needMorePlayers);
    expect(stageOverlay.querySelector('[role="alert"]')?.textContent).toBe(labels.relayWarning);
    expect(button("remove-bot").disabled).toBe(true);
    expect(button("start-match").disabled).toBe(true);
    button("add-bot").click();
    expect(callbacks.onAddBot).toHaveBeenCalledOnce();

    ui.showRoom(lobby);
    const seats = find("lobby-seats");
    expect(seats?.children).toHaveLength(2);
    expect(seats?.firstElementChild?.querySelector("strong")?.textContent).toBe("Alice");
    expect(seats?.lastElementChild?.querySelector("strong")?.textContent).toBe("Bob");
    expect(
      Array.from(stageOverlay.querySelectorAll(".holdem-p2p-tag"), (tag) => tag.textContent),
    ).toEqual([labels.roleHost, labels.youBadge, labels.botBadge]);
    expect(stageOverlay.querySelector('[role="alert"]')?.textContent).toBe("");
    expect(button("add-bot").disabled).toBe(true);
    button("remove-bot").click();
    button("start-match").click();
    expect(callbacks.onRemoveBot).toHaveBeenCalledOnce();
    expect(callbacks.onStartMatch).toHaveBeenCalledOnce();

    ui.showRoom({ ...lobby, isHost: false, selfPeerId: "guest", status: labels.waitingForHost });
    expect(find("room-badge")?.textContent).toBe("Guest / PLAY23");
    expect(seats?.textContent).not.toContain(labels.youBadge);
    for (const id of ["add-bot", "remove-bot", "start-match"]) {
      expect(button(id).hidden).toBe(true);
    }
    button("lobby-leave").click();
    expect(callbacks.onLeaveRoom).toHaveBeenCalledOnce();
  });

  it("경기와 종료 화면으로 전환하면 로비 QR을 비우고 두 화면에 표시하지 않는다", () => {
    const { ui, find } = mountRoom();
    ui.showRoom(lobby);
    const qr = find("invite-qr");
    expect(qr?.querySelector("svg")).toBeInstanceOf(SVGElement);

    ui.showLiveBar({ roomCode, isHost: true });
    ui.selectInviteInput();
    expect(find("invite-qr")).toBeNull();
    expect(find("invite-qr-svg")).toBeNull();
    expect(qr?.hasAttribute("hidden")).toBe(true);
    expect(qr?.querySelector("svg")).toBeNull();

    ui.showRoom(lobby);
    expect(qr?.hasAttribute("hidden")).toBe(false);
    expect(qr?.querySelector("svg")).toBeInstanceOf(SVGElement);

    ui.showEnded(labels.hostDisconnected);
    expect(find("invite-qr")).toBeNull();
    expect(find("invite-qr-svg")).toBeNull();
    expect(qr?.hasAttribute("hidden")).toBe(true);
    expect(qr?.querySelector("svg")).toBeNull();
  });

  it("shows live notices and offers recovery after the match ends", () => {
    const { ui, callbacks, toolbarExtra, stageOverlay, find, button } = mountRoom();
    ui.showRoom(lobby);
    ui.showLiveBar({ roomCode, isHost: true, notice: labels.relayWarning });
    expect(ui.isOverlayOpen()).toBe(false);
    expect(stageOverlay.childElementCount).toBe(0);
    expect(find("p2p-diagnostics")).toBeNull();
    expect(button("return-lobby").hidden).toBe(false);
    button("return-lobby").click();
    expect(callbacks.onReturnToLobby).toHaveBeenCalledOnce();
    const banner = find("p2p-live-banner");
    expect(banner?.getAttribute("role")).toBe("status");
    expect(banner?.textContent).toBe(labels.relayWarning);
    ui.showLiveNotice(labels.notYourTurnNotice);
    expect(banner?.textContent).toBe(labels.notYourTurnNotice);

    ui.showLiveBar({ roomCode, isHost: false });
    expect(button("return-lobby").hidden).toBe(true);
    expect(find("room-badge")?.textContent).toBe("Guest / PLAY23");
    expect(banner?.textContent).toBe("");
    button("leave-room").click();
    expect(callbacks.onLeaveRoom).toHaveBeenCalledOnce();

    ui.showEnded(labels.hostDisconnected, labels.sendWarning);
    expect(ui.isOverlayOpen()).toBe(true);
    expect(stageOverlay.firstElementChild).toBe(find("p2p-ended"));
    expect(find("p2p-diagnostics")).toBeNull();
    expect(stageOverlay.querySelector('[role="status"]')?.textContent).toBe(
      labels.hostDisconnected,
    );
    expect(stageOverlay.querySelector('[role="alert"]')?.textContent).toBe(labels.sendWarning);
    expect(toolbarExtra.querySelector(".holdem-p2p-bar")).toBeNull();
    button("back-setup").click();
    expect(callbacks.onLeaveRoom).toHaveBeenCalledTimes(2);
    button("back-solo").click();
    expect(callbacks.onSwitchMode).toHaveBeenCalledWith("solo");
  });

  it("keeps the invitation selectable across live updates and restores it to the lobby", () => {
    const { ui, callbacks, toolbarExtra, stageOverlay, find, button, input } = mountRoom();
    ui.setInviteUrl("https://example.com/holdem?room=OTHER");
    expect(ui.getInviteUrl()).toBe("https://example.com/holdem?room=OTHER");
    ui.showRoom(lobby);
    const invite = input("invite-url");
    const field = invite.closest("label");
    const copy = button("lobby-copy");
    const row = copy.parentElement;
    expect(field).not.toBeNull();
    expect(field?.nextElementSibling).toBe(copy);
    expect(invite.readOnly).toBe(true);
    expect(invite.value).toBe(lobby.inviteUrl);
    button("lobby-copy").click();
    button("copy-invite").click();
    expect(callbacks.onCopyInvite).toHaveBeenCalledTimes(2);
    ui.setCopied(true);
    expect(button("lobby-copy").textContent).toBe(labels.copied);
    expect(button("copy-invite").textContent).toBe(labels.copied);

    ui.showLiveBar({ roomCode, isHost: true });
    ui.selectInviteInput();
    ui.showLiveBar({ roomCode, isHost: true });
    expect(toolbarExtra.contains(invite)).toBe(true);
    expect(document.activeElement).toBe(invite);
    expect(invite.selectionStart).toBe(0);
    expect(invite.selectionEnd).toBe(lobby.inviteUrl.length);
    ui.showRoom(lobby);
    expect(stageOverlay.contains(invite)).toBe(true);
    expect(input("invite-url")).toBe(invite);
    expect(invite.closest("label")).toBe(field);
    expect(row?.firstElementChild).toBe(field);
    expect(field?.nextElementSibling).toBe(copy);
    expect(toolbarExtra.contains(invite)).toBe(false);
    ui.selectInviteInput();
    ui.showRoom(lobby);
    expect(document.activeElement).toBe(invite);
    expect(field?.nextElementSibling).toBe(copy);
    expect(find("return-lobby")).toBeNull();
    expect(find("p2p-live-banner")).toBeNull();

    ui.clearSessionUi();
    expect(toolbarExtra.childElementCount).toBe(1);
    expect(find("invite-qr")?.hasAttribute("hidden")).toBe(true);
    expect(find("invite-qr-svg")).toBeNull();
    expect(button("lobby-copy").textContent).toBe(labels.copyInvite);
    ui.showRoom(lobby);
    expect(button("copy-invite").textContent).toBe(labels.copyInvite);
  });

  it("removes both slots' contents and aborts even detached controls on disposal", () => {
    const { ui, callbacks, toolbarExtra, stageOverlay, button, input } = mountRoom();
    ui.showSetup();
    const mode = button("mode-p2p");
    const join = button("join-room");
    const code = input("room-code-input");
    ui.showRoom(lobby);
    const start = button("start-match");
    ui.showLiveBar({ roomCode, isHost: true });
    ui.dispose();
    expect(toolbarExtra.childNodes).toHaveLength(0);
    expect(stageOverlay.childNodes).toHaveLength(0);
    start.click();
    mode.click();
    join.click();
    const enter = new KeyboardEvent("keydown", { key: "Enter", cancelable: true });
    code.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);
    expect(callbacks.onStartMatch).not.toHaveBeenCalled();
    expect(callbacks.onSwitchMode).not.toHaveBeenCalled();
    expect(callbacks.onJoinRoom).not.toHaveBeenCalled();
  });
});
