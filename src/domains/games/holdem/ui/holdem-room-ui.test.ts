// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { getHoldemLabels } from "./get-holdem-labels.ts";
import {
  type HoldemRoomLobbyState,
  HoldemRoomUi,
  type HoldemRoomUiCallbacks,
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

/** 테이블 없이도 포커스와 텍스트 선택이 작동하도록 방 UI용 슬롯 두 개만 DOM에 추가합니다. */
function mountRoom(initialRoomCode?: string) {
  const container = document.createElement("div");
  const toolbarExtra = document.createElement("div");
  const stageOverlay = document.createElement("div");
  container.append(toolbarExtra, stageOverlay);
  document.body.append(container);
  onTestFinished(() => container.remove());

  const callbacks = {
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
  const ui = new HoldemRoomUi(
    { toolbarExtra, stageOverlay },
    { labels, callbacks, initialRoomCode },
  );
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
  it("translates setup in place without losing input or closing diagnostics", () => {
    const { ui, find, button, input, stageOverlay } = mountRoom(roomCode);
    ui.setMode("p2p");
    ui.showSetup();
    const setup = find("p2p-lobby");
    const name = input("p2p-nickname");
    const code = input("room-code-input");
    name.value = " 지민 ";
    code.value = " abc1 ";
    code.focus();
    const details = find("p2p-diagnostics");
    details?.setAttribute("open", "");
    const ko = { ...getHoldemLabels("ko").p2p, roomCodePlaceholder: "ROOM42" };

    ui.setLocale(ko);

    expect(stageOverlay.firstElementChild).toBe(setup);
    expect(find("mode-switch")?.getAttribute("aria-label")).toBe(ko.modeSwitch);
    expect(button("mode-solo").textContent).toBe(ko.soloMode);
    expect(button("mode-p2p").textContent).toBe(ko.p2pMode);
    expect(button("mode-p2p").getAttribute("aria-pressed")).toBe("true");
    expect(setup?.querySelector("h2")?.textContent).toBe(ko.title);
    expect(setup?.querySelector(".holdem-p2p-subtitle")?.textContent).toBe(ko.subtitle);
    expect(setup?.querySelector(".holdem-p2p-notice")?.textContent).toBe(ko.trustNotice);
    expect(input("p2p-nickname").value).toBe(" 지민 ");
    expect(name.closest("label")?.textContent).toBe(ko.nickname);
    expect(name.placeholder).toBe(ko.nicknamePlaceholder);
    expect(button("create-room").textContent).toBe(ko.createRoom);
    expect(input("room-code-input").value).toBe(" abc1 ");
    expect(document.activeElement).toBe(code);
    expect(code.closest("label")?.textContent).toBe(ko.roomCode);
    expect(code.placeholder).toBe(ko.roomCodePlaceholder);
    expect(button("join-room").textContent).toBe(ko.joinRoom);
    expect(details?.querySelector("summary")?.textContent).toBe(ko.diagnosticsTitle);
    expect(details?.querySelector("li")?.textContent).toBe(ko.diagnosticsEmpty);
    expect(details?.hasAttribute("open")).toBe(true);
  });

  it("translates room, live and recovery controls while retaining copy and badge state", () => {
    const { ui, find, button, input } = mountRoom();
    const ko = getHoldemLabels("ko").p2p;
    ui.showRoom(lobby);
    ui.renderDiagnostics(["[host] transport-error"]);
    ui.setCopied(true);
    ui.setLocale(ko);

    expect(find("p2p-room")?.querySelector("h2")?.textContent).toBe(ko.roomCode);
    expect(find("room-badge")?.textContent).toBe("호스트 / PLAY23");
    expect(input("invite-url").closest("label")?.textContent).toBe(ko.inviteUrl);
    expect(button("copy-invite").textContent).toBe(ko.copied);
    expect(button("lobby-copy").textContent).toBe(ko.copied);
    expect(find("p2p-room")?.querySelector(".holdem-p2p-heading")?.textContent).toBe(
      ko.seatsHeading,
    );
    expect(button("add-bot").textContent).toBe(ko.addBot);
    expect(button("remove-bot").textContent).toBe(ko.removeBot);
    expect(button("start-match").textContent).toBe(ko.startMatch);
    expect(button("lobby-leave").textContent).toBe(ko.leaveRoom);
    expect(find("p2p-diagnostics")?.querySelector("li")?.textContent).toBe(
      "[host] transport-error",
    );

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
    ui.setMode("p2p");
    ui.showSetup();
    expect(solo.getAttribute("aria-pressed")).toBe("false");
    expect(p2p.getAttribute("aria-pressed")).toBe("true");

    solo.click();
    expect(callbacks.onSwitchMode).toHaveBeenLastCalledWith("solo");
    ui.setMode("solo");
    expect(solo.getAttribute("aria-pressed")).toBe("true");
    expect(p2p.getAttribute("aria-pressed")).toBe("false");
    expect(ui.isOverlayOpen()).toBe(false);
  });

  it("prefills an invitation and submits only a non-composing Enter from the code input", () => {
    const { ui, callbacks, button, input } = mountRoom(roomCode);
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

  it("moves diagnostics to the live bar and offers recovery after the match ends", () => {
    const { ui, callbacks, toolbarExtra, stageOverlay, find, button } = mountRoom();
    ui.showRoom(lobby);
    const diagnostics = find("p2p-diagnostics");
    ui.showLiveBar({ roomCode, isHost: true, notice: labels.relayWarning });
    expect(ui.isOverlayOpen()).toBe(false);
    expect(stageOverlay.childElementCount).toBe(0);
    expect(toolbarExtra.contains(diagnostics)).toBe(true);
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
    expect(stageOverlay.contains(diagnostics)).toBe(true);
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
    const { ui, callbacks, toolbarExtra, stageOverlay, button, input } = mountRoom();
    ui.setInviteUrl("https://example.com/holdem?room=OTHER");
    expect(ui.getInviteUrl()).toBe("https://example.com/holdem?room=OTHER");
    ui.showRoom(lobby);
    const invite = input("invite-url");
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
    expect(toolbarExtra.querySelector("details")).toBeNull();

    ui.clearSessionUi();
    expect(toolbarExtra.childElementCount).toBe(1);
    expect(button("lobby-copy").textContent).toBe(labels.copyInvite);
    ui.showRoom(lobby);
    expect(button("copy-invite").textContent).toBe(labels.copyInvite);
  });

  it("keeps the diagnostics disclosure accessible and renders plain text in supplied order", () => {
    const { ui, find } = mountRoom();
    ui.showSetup();
    const details = find("p2p-diagnostics");
    if (!(details instanceof HTMLDetailsElement)) {
      throw new Error("Missing room diagnostics");
    }
    expect(details.open).toBe(false);
    const summary = details.querySelector("summary");
    expect(summary?.textContent).toBe(labels.diagnosticsTitle);
    for (const token of [
      "list-none",
      "[&::-webkit-details-marker]:hidden",
      "flex",
      "min-h-[44px]",
      "items-center",
    ]) {
      expect(summary?.classList.contains(token)).toBe(true);
    }
    const lines = () => Array.from(details.querySelectorAll("ol > li"), (item) => item.textContent);
    expect(lines()).toEqual([labels.diagnosticsEmpty]);
    details.open = true;
    ui.renderDiagnostics(["[host] transport-error", "<b>connected</b>"]);
    expect(lines()).toEqual(["[host] transport-error", "<b>connected</b>"]);
    ui.renderDiagnostics([]);
    expect(lines()).toEqual([labels.diagnosticsEmpty]);
    expect(details.open).toBe(true);
  });

  it("removes both slots' contents and aborts even detached controls on disposal", () => {
    const { ui, callbacks, toolbarExtra, stageOverlay, button, input } = mountRoom();
    ui.showSetup();
    const mode = button("mode-p2p");
    const join = button("join-room");
    const code = input("room-code-input");
    ui.dispose();
    expect(toolbarExtra.childNodes).toHaveLength(0);
    expect(stageOverlay.childNodes).toHaveLength(0);
    mode.click();
    join.click();
    const enter = new KeyboardEvent("keydown", { key: "Enter", cancelable: true });
    code.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);
    expect(callbacks.onSwitchMode).not.toHaveBeenCalled();
    expect(callbacks.onJoinRoom).not.toHaveBeenCalled();
  });
});
