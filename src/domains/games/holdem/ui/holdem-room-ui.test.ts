// @vitest-environment happy-dom
// cspell:words labelledby
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { getHoldemLabels } from "./get-holdem-labels.ts";
import type { HoldemRoomLobbyState } from "./holdem-room-lobby.ts";
import {
  HoldemRoomUi,
  type HoldemRoomUiCallbacks,
  type HoldemRoomUiOptions,
} from "./holdem-room-ui.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";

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
function mountRoom({
  isStandalone = false,
  ...options
}: Omit<HoldemRoomUiOptions, "labels" | "callbacks"> & { isStandalone?: boolean } = {}) {
  const container = document.createElement("div");
  if (!isStandalone) {
    container.className = "holdem-app";
  }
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

  return { ui, callbacks, container, toolbarExtra, stageOverlay, find, button, input };
}

/** 비동기 응답을 기다리는 동안 다른 테이블에서 방 코드를 입력하는 상황을 만듭니다. */
function focusOtherTable() {
  const other = mountRoom();
  other.ui.showSetup();
  const code = other.input("room-code-input");
  code.focus();
  return code;
}

function pressEscape(target: EventTarget = window) {
  const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

describe("HoldemRoomUi", () => {
  it("세 카드에 진입하면 제목이 연결된 다이얼로그의 닫기 버튼에 포커스를 두고 제자리에서 번역한다", () => {
    const { ui, find, button } = mountRoom();
    const ko = getHoldemLabels("ko").p2p;
    expect(document.activeElement).not.toBe(button("mode-solo"));

    for (const id of ["p2p-lobby", "p2p-room", "p2p-ended"]) {
      if (id === "p2p-lobby") {
        ui.showSetup();
      } else if (id === "p2p-room") {
        ui.showRoom(lobby);
      } else {
        ui.showEnded(labels.hostDisconnected);
      }

      const card = find(id);
      const close = button("p2p-close");
      expect(card?.getAttribute("role")).toBe("dialog");
      expect(card?.getAttribute("aria-labelledby")).toBe(card?.querySelector("h2")?.id);
      expect(card?.hasAttribute("aria-modal")).toBe(false);
      expect(card?.contains(close)).toBe(true);
      expect(close.hidden).toBe(false);
      expect(close.getAttribute("aria-label")).toBe(labels.close);
      expect(close.title).toBe(labels.close);
      const icon = close.querySelector('svg[aria-hidden="true"]');
      expect(icon).toBeInstanceOf(SVGElement);
      expect(document.activeElement).toBe(close);
      ui.setLocale(ko);
      expect(button("p2p-close")).toBe(close);
      expect(close.getAttribute("aria-label")).toBe(ko.close);
      expect(close.title).toBe(ko.close);
      expect(close.querySelector('svg[aria-hidden="true"]')).toBe(icon);
      ui.setLocale(labels);
    }

    ui.setMode("solo");
    expect(document.activeElement).toBe(button("mode-solo"));
    button("mode-p2p").focus();
    ui.setMode("solo");
    expect(document.activeElement).toBe(button("mode-p2p"));
  });

  it.each(["idle", "error", "connecting", "ended"])(
    "%s에서 카드 내부 클릭은 무시하고 닫기, Escape, 배경 직접 클릭으로 솔로 복귀를 요청한다",
    (phase) => {
      const { ui, callbacks, button, stageOverlay } = mountRoom();
      if (phase === "ended") {
        ui.showEnded(labels.hostDisconnected);
      } else {
        ui.showSetup({
          isConnecting: phase === "connecting",
          alert: phase === "error" ? labels.connectFailed : "",
        });
      }

      stageOverlay.querySelector("h2")?.click();
      expect(callbacks.onSwitchMode).not.toHaveBeenCalled();
      const close = button("p2p-close");
      expect(close.disabled).toBe(false);
      close.click();
      expect(callbacks.onSwitchMode).toHaveBeenCalledExactlyOnceWith("solo");
      expect(pressEscape().defaultPrevented).toBe(true);
      expect(callbacks.onSwitchMode).toHaveBeenNthCalledWith(2, "solo");
      stageOverlay.click();
      expect(callbacks.onSwitchMode).toHaveBeenNthCalledWith(3, "solo");
      expect(callbacks.onLeaveRoom).not.toHaveBeenCalled();
    },
  );

  it("두 테이블에서 설정을 열면 포커스가 있는 테이블만 Escape를 처리한다", () => {
    const first = mountRoom();
    const second = mountRoom();
    second.ui.showSetup();
    const code = second.input("room-code-input");
    code.focus();
    first.ui.showSetup();
    expect(document.activeElement).toBe(code);

    expect(pressEscape(code).defaultPrevented).toBe(true);
    expect(first.callbacks.onSwitchMode).not.toHaveBeenCalled();
    expect(second.callbacks.onSwitchMode).toHaveBeenCalledExactlyOnceWith("solo");
  });

  it("다른 테이블의 모달이 열려 있으면 body에서 Escape를 누르거나 카드가 바뀌어도 개입하지 않는다", () => {
    const { ui, callbacks, button } = mountRoom();
    const other = mountRoom();
    ui.showSetup();
    const modal = document.createElement("div");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    other.container.append(modal);
    button("p2p-close").blur();
    expect(document.activeElement).toBe(document.body);

    expect(pressEscape(document.body).defaultPrevented).toBe(false);
    expect(callbacks.onSwitchMode).not.toHaveBeenCalled();
    ui.showRoom(lobby);
    expect(document.activeElement).toBe(document.body);
    ui.selectInviteInput();
    expect(document.activeElement).toBe(document.body);
    ui.setMode("solo");
    expect(document.activeElement).toBe(document.body);
  });

  it("앱 바의 선택 상자에서 누른 Escape를 가로채지 않는다", () => {
    const { ui, callbacks } = mountRoom();
    ui.showSetup();
    const select = document.createElement("select");
    document.body.append(select);
    onTestFinished(() => select.remove());
    select.focus();
    expect(document.activeElement).toBe(select);

    expect(pressEscape(select).defaultPrevented).toBe(false);
    expect(callbacks.onSwitchMode).not.toHaveBeenCalled();
  });

  it("body에서 Escape를 누르면 마지막으로 표시하거나 포커스를 받은 테이블만 닫기를 요청한다", () => {
    const first = mountRoom();
    const second = mountRoom();
    first.ui.showSetup();
    second.ui.showSetup();
    first.button("p2p-close").blur();
    expect(document.activeElement).toBe(document.body);

    expect(pressEscape(document.body).defaultPrevented).toBe(true);
    expect(first.callbacks.onSwitchMode).not.toHaveBeenCalled();
    expect(second.callbacks.onSwitchMode).toHaveBeenCalledExactlyOnceWith("solo");

    const mode = first.button("mode-p2p");
    mode.focus();
    mode.blur();
    expect(document.activeElement).toBe(document.body);
    expect(pressEscape(document.body).defaultPrevented).toBe(true);
    expect(first.callbacks.onSwitchMode).toHaveBeenCalledExactlyOnceWith("solo");
    expect(second.callbacks.onSwitchMode).toHaveBeenCalledOnce();
  });

  it("마지막 테이블을 dispose하면 body에서 누른 Escape를 이전 테이블이 처리한다", () => {
    const first = mountRoom();
    const second = mountRoom();
    first.ui.showSetup();
    second.ui.showSetup();
    first.button("p2p-close").blur();
    second.ui.dispose();

    expect(document.activeElement).toBe(document.body);
    expect(pressEscape(document.body).defaultPrevented).toBe(true);
    expect(first.callbacks.onSwitchMode).toHaveBeenCalledExactlyOnceWith("solo");
    expect(second.callbacks.onSwitchMode).not.toHaveBeenCalled();
  });

  it.each(["solo", "live", "dispose"])(
    "앱 없이 열린 두 카드 중 마지막 카드를 %s로 닫으면 남은 카드가 Escape를 처리한다",
    (phase) => {
      const first = mountRoom({ isStandalone: true });
      const second = mountRoom({ isStandalone: true });
      first.ui.showSetup();
      second.ui.showSetup();
      expect(pressEscape().defaultPrevented).toBe(true);
      expect(first.callbacks.onSwitchMode).not.toHaveBeenCalled();
      expect(second.callbacks.onSwitchMode).toHaveBeenCalledExactlyOnceWith("solo");

      if (phase === "solo") {
        second.ui.setMode("solo");
      } else if (phase === "live") {
        second.ui.showLiveBar(lobby);
      } else {
        second.ui.dispose();
      }

      expect(pressEscape().defaultPrevented).toBe(true);
      expect(first.callbacks.onSwitchMode).toHaveBeenCalledExactlyOnceWith("solo");
      expect(second.callbacks.onSwitchMode).toHaveBeenCalledOnce();
    },
  );

  it("다른 테이블에서 입력하는 동안 연결이 끝나면 포커스를 유지한 채 로비를 표시한다", () => {
    const { ui, input } = mountRoom();
    ui.showSetup({ isConnecting: true });
    const code = focusOtherTable();

    ui.showRoom(lobby);

    expect(input("invite-url").value).toBe(lobby.inviteUrl);
    expect(document.activeElement).toBe(code);
  });

  it("다른 테이블에서 입력하는 동안 복사가 실패해도 초대 링크로 포커스나 선택을 옮기지 않는다", () => {
    const { ui, input } = mountRoom();
    ui.showRoom(lobby);
    const invite = input("invite-url");
    invite.setSelectionRange(0, 0);
    const code = focusOtherTable();

    ui.selectInviteInput();

    expect(invite.selectionEnd).toBe(0);
    expect(document.activeElement).toBe(code);
  });

  it("솔로로 복귀해도 다른 테이블의 입력란에 포커스를 유지한다", () => {
    const { ui } = mountRoom();
    ui.showRoom(lobby);
    const code = focusOtherTable();

    ui.setMode("solo");

    expect(ui.isOverlayOpen()).toBe(false);
    expect(document.activeElement).toBe(code);
  });

  it("호스트가 로비에서 솔로를 선택하면 해산을 승인한 뒤에만 전환을 요청한다", () => {
    const { ui, callbacks, button, find } = mountRoom();
    ui.setMode("p2p");
    ui.showRoom(lobby);
    button("mode-solo").click();

    expect(callbacks.onSwitchMode).not.toHaveBeenCalled();
    expect(find("p2p-disband-confirm")?.hasAttribute("hidden")).toBe(false);
    expect(document.activeElement).toBe(button("p2p-disband-cancel"));
    button("p2p-disband-cancel").click();
    expect(document.activeElement).toBe(button("mode-solo"));
    expect(callbacks.onSwitchMode).not.toHaveBeenCalled();

    button("mode-solo").click();
    button("p2p-disband-confirm-action").click();
    expect(callbacks.onSwitchMode).toHaveBeenCalledExactlyOnceWith("solo");
  });

  it.each(["lobby-leave", "leave-room"])(
    "호스트가 로비에서 %s로 나가기를 취소하면 방에 남고 해산을 승인하면 설정으로 돌아간다",
    (id) => {
      const { ui, callbacks, button, find } = mountRoom();
      ui.showRoom(lobby);
      const banner = find("p2p-disband-confirm");
      const cancel = button("p2p-disband-cancel");

      button(id).click();
      expect(banner?.hasAttribute("hidden")).toBe(false);
      expect(banner?.querySelector("p")?.textContent).toBe(labels.disbandLeaveMessage);
      expect(document.activeElement).toBe(cancel);
      cancel.click();
      expect(banner?.hasAttribute("hidden")).toBe(true);
      expect(document.activeElement).toBe(button(id));
      expect(callbacks.onLeaveRoom).not.toHaveBeenCalled();

      button(id).click();
      expect(banner?.hasAttribute("hidden")).toBe(false);
      expect(callbacks.onLeaveRoom).not.toHaveBeenCalled();
      button("p2p-disband-confirm-action").click();
      expect(banner?.hasAttribute("hidden")).toBe(true);
      expect(callbacks.onLeaveRoom).toHaveBeenCalledExactlyOnceWith();
      expect(callbacks.onSwitchMode).not.toHaveBeenCalled();
    },
  );

  it.each(["lobby-leave", "leave-room"])(
    "게스트가 로비에서 %s를 누르면 즉시 설정으로 돌아간다",
    (id) => {
      const { ui, callbacks, button, find } = mountRoom();
      ui.showRoom({ ...lobby, isHost: false });
      button(id).click();
      expect(find("p2p-disband-confirm")?.hasAttribute("hidden")).toBe(true);
      expect(callbacks.onLeaveRoom).toHaveBeenCalledExactlyOnceWith();
      expect(callbacks.onSwitchMode).not.toHaveBeenCalled();
    },
  );

  it.each([
    { from: "solo", to: "setup" },
    { from: "setup", to: "solo" },
  ] as const)(
    "해산 확인 중 $from에서 $to로 바꾸면 언어 전환 후에도 마지막 목적지로만 이동한다",
    ({ from, to }) => {
      const { ui, callbacks, button, find } = mountRoom();
      const ko = getHoldemLabels("ko").p2p;
      ui.showRoom(lobby);
      const banner = find("p2p-disband-confirm");
      const buttons = { solo: button("p2p-close"), setup: button("lobby-leave") };
      const messages = { solo: labels.disbandConfirmMessage, setup: labels.disbandLeaveMessage };

      buttons[from].click();
      expect(banner?.hasAttribute("hidden")).toBe(false);
      expect(banner?.querySelector("p")?.textContent).toBe(messages[from]);
      buttons[to].click();
      expect(banner?.querySelector("p")?.textContent).toBe(messages[to]);
      ui.setLocale(ko);
      expect(banner?.hasAttribute("hidden")).toBe(false);
      expect(banner?.querySelector("p")?.textContent).toBe(
        to === "setup" ? ko.disbandLeaveMessage : ko.disbandConfirmMessage,
      );
      expect(callbacks.onLeaveRoom).not.toHaveBeenCalled();
      expect(callbacks.onSwitchMode).not.toHaveBeenCalled();

      button("p2p-disband-confirm-action").click();
      expect(banner?.hasAttribute("hidden")).toBe(true);
      expect(callbacks.onLeaveRoom.mock.calls).toEqual(to === "setup" ? [[]] : []);
      expect(callbacks.onSwitchMode.mock.calls).toEqual(to === "solo" ? [["solo"]] : []);
    },
  );

  it("해산 목적지를 새 버튼으로 바꾸고 취소하면 마지막 버튼으로 돌아간다", () => {
    const { ui, button } = mountRoom();
    ui.showRoom(lobby);
    button("p2p-close").click();
    button("lobby-leave").click();
    button("p2p-disband-cancel").click();
    expect(document.activeElement).toBe(button("lobby-leave"));
  });

  it("해산을 요청한 도구 모음이 사라지면 취소 시 로비 닫기로 돌아간다", () => {
    const { ui, button } = mountRoom();
    ui.showRoom(lobby);
    button("leave-room").click();
    ui.clearSessionUi();
    button("p2p-disband-cancel").click();

    expect(document.activeElement).toBe(button("p2p-close"));
  });

  it("Escape로 해산을 요청한 버튼이 숨겨지면 취소 시 로비 닫기로 돌아간다", () => {
    const { ui, button } = mountRoom();
    ui.showRoom(lobby);
    button("lobby-leave").focus();
    pressEscape();
    expect(document.activeElement).toBe(button("p2p-disband-cancel"));

    button("lobby-leave").hidden = true;
    button("p2p-disband-cancel").click();

    expect(document.activeElement).toBe(button("p2p-close"));
  });

  it("해산 확인창 밖으로 포커스를 옮긴 뒤 Escape로 취소해도 포커스를 유지한다", () => {
    const { ui, button, find } = mountRoom();
    ui.showRoom(lobby);
    button("lobby-leave").click();
    button("lobby-copy").focus();

    pressEscape();

    expect(find("p2p-disband-confirm")?.hasAttribute("hidden")).toBe(true);
    expect(document.activeElement).toBe(button("lobby-copy"));
  });

  it("방 나가기를 Escape로 취소한 뒤 다시 Escape를 누르면 솔로 복귀를 확인한다", () => {
    const { ui, callbacks, button, find } = mountRoom();
    ui.showRoom(lobby);
    button("lobby-leave").click();
    const banner = find("p2p-disband-confirm");
    expect(banner?.querySelector("p")?.textContent).toBe(labels.disbandLeaveMessage);
    pressEscape();
    expect(banner?.hasAttribute("hidden")).toBe(true);
    expect(document.activeElement).toBe(button("lobby-leave"));

    pressEscape();
    expect(banner?.hasAttribute("hidden")).toBe(false);
    expect(banner?.querySelector("p")?.textContent).toBe(labels.disbandConfirmMessage);
    button("p2p-disband-confirm-action").click();
    expect(callbacks.onSwitchMode).toHaveBeenCalledExactlyOnceWith("solo");
    expect(callbacks.onLeaveRoom).not.toHaveBeenCalled();
  });

  it("게스트가 로비에서 솔로를 선택하면 확인 없이 전환을 요청한다", () => {
    const { ui, callbacks, button, find } = mountRoom();
    ui.setMode("p2p");
    ui.showRoom({ ...lobby, isHost: false });
    button("mode-solo").click();

    expect(find("p2p-disband-confirm")?.hasAttribute("hidden")).toBe(true);
    expect(callbacks.onSwitchMode).toHaveBeenCalledExactlyOnceWith("solo");
  });

  it.each(["setup", "ended", "live"])(
    "호스트가 로비를 벗어나 %s에서 솔로를 선택하면 즉시 전환을 요청한다",
    (phase) => {
      const { ui, callbacks, button } = mountRoom();
      ui.setMode("p2p");
      ui.showRoom(lobby);
      if (phase === "setup") {
        ui.showSetup();
      } else if (phase === "ended") {
        ui.showEnded("");
      } else {
        ui.showLiveBar(lobby);
      }

      button("mode-solo").click();
      expect(callbacks.onSwitchMode).toHaveBeenCalledExactlyOnceWith("solo");
    },
  );

  it("게스트는 로비 배경 클릭을 무시하고 닫기와 Escape로 즉시 솔로로 돌아간다", () => {
    const { ui, callbacks, button, stageOverlay } = mountRoom();
    ui.showRoom({ ...lobby, isHost: false });
    stageOverlay.click();
    expect(callbacks.onSwitchMode).not.toHaveBeenCalled();
    button("p2p-close").click();
    expect(callbacks.onSwitchMode).toHaveBeenCalledExactlyOnceWith("solo");
    expect(pressEscape().defaultPrevented).toBe(true);
    expect(callbacks.onSwitchMode).toHaveBeenNthCalledWith(2, "solo");
    expect(callbacks.onLeaveRoom).not.toHaveBeenCalled();
  });

  it("호스트는 배경 클릭을 무시하고 Escape나 계속 대기로 해산을 취소하며 승인해야 솔로로 돌아간다", () => {
    const { ui, callbacks, button, find, stageOverlay } = mountRoom();
    ui.showRoom(lobby);
    const close = button("p2p-close");
    const cancel = button("p2p-disband-cancel");
    const banner = find("p2p-disband-confirm");
    stageOverlay.click();
    expect(banner?.hasAttribute("hidden")).toBe(true);

    close.click();
    expect(banner?.hasAttribute("hidden")).toBe(false);
    expect(document.activeElement).toBe(cancel);
    stageOverlay.click();
    expect(banner?.hasAttribute("hidden")).toBe(false);
    expect(pressEscape().defaultPrevented).toBe(true);
    expect(banner?.hasAttribute("hidden")).toBe(true);
    expect(document.activeElement).toBe(close);

    expect(pressEscape().defaultPrevented).toBe(true);
    expect(banner?.hasAttribute("hidden")).toBe(false);
    expect(document.activeElement).toBe(cancel);
    cancel.click();
    expect(banner?.hasAttribute("hidden")).toBe(true);
    expect(document.activeElement).toBe(close);
    expect(callbacks.onSwitchMode).not.toHaveBeenCalled();

    close.click();
    button("p2p-disband-confirm-action").click();
    expect(callbacks.onSwitchMode).toHaveBeenCalledExactlyOnceWith("solo");
    expect(callbacks.onLeaveRoom).not.toHaveBeenCalled();
  });

  it("규칙이 열려 있으면 카드 전환과 솔로 복귀 중 포커스와 Escape 처리를 규칙에 맡긴다", () => {
    const { ui, callbacks, button } = mountRoom({ isRulesOpen: () => true });
    const outside = button("mode-p2p");
    outside.focus();
    ui.showSetup();
    expect(document.activeElement).toBe(outside);
    expect(pressEscape().defaultPrevented).toBe(false);
    ui.showRoom(lobby);
    expect(document.activeElement).toBe(outside);
    expect(pressEscape().defaultPrevented).toBe(false);
    ui.showEnded("");
    expect(document.activeElement).toBe(outside);
    expect(pressEscape().defaultPrevented).toBe(false);
    ui.setMode("solo");
    expect(document.activeElement).toBe(outside);
    expect(callbacks.onSwitchMode).not.toHaveBeenCalled();
  });

  it.each(["solo", "live"])(
    "%s로 이동하면 해산 확인을 초기화하고 닫기 입력을 무시한다",
    (phase) => {
      const { ui, callbacks, button, find, stageOverlay } = mountRoom();
      ui.showRoom(lobby);
      button("p2p-close").click();
      if (phase === "solo") {
        ui.setMode("solo");
      } else {
        ui.showLiveBar(lobby);
      }
      expect(pressEscape().defaultPrevented).toBe(false);
      stageOverlay.click();
      expect(callbacks.onSwitchMode).not.toHaveBeenCalled();
      ui.showRoom(lobby);
      expect(find("p2p-disband-confirm")?.hasAttribute("hidden")).toBe(true);
      expect(document.activeElement).toBe(button("p2p-close"));
    },
  );

  it.each(["room-code-input", "join-room"])(
    "설정 경고가 바뀌면 %s 포커스를 유지하고 연결 중 비활성화되면 닫기로 이동한다",
    (id) => {
      const { ui, button, input } = mountRoom();
      ui.showSetup();
      const control = id === "join-room" ? button(id) : input(id);
      control.focus();
      ui.showSetup({ alert: labels.connectFailed });
      expect(document.activeElement).toBe(control);
      ui.showSetup({ isConnecting: true });
      expect(control.disabled).toBe(true);
      expect(document.activeElement).toBe(button("p2p-close"));
    },
  );

  it("연결 중 언어를 바꾸고 설정 화면을 갱신해도 도구 모음의 나가기 버튼에 포커스를 유지한다", () => {
    const { ui, button } = mountRoom();
    ui.showSetup({ isConnecting: true });
    const leave = button("leave-room");
    leave.focus();
    ui.setLocale(getHoldemLabels("ko").p2p);
    ui.showSetup({ isConnecting: true });
    expect(document.activeElement).toBe(leave);
  });

  it("카드가 열린 채로 해제하면 포커스를 복원하지 않고 모든 닫기 입력을 무시한다", () => {
    const { ui, callbacks, button, stageOverlay } = mountRoom();
    ui.showSetup();
    const close = button("p2p-close");
    const focusSolo = vi.spyOn(button("mode-solo"), "focus");
    onTestFinished(() => focusSolo.mockRestore());

    ui.dispose();
    expect(focusSolo).not.toHaveBeenCalled();
    expect(pressEscape().defaultPrevented).toBe(false);
    stageOverlay.click();
    close.click();
    expect(callbacks.onSwitchMode).not.toHaveBeenCalled();
  });

  it("솔로로 돌아갈 때 자동 입력된 초대 코드만 지우고 직접 편집한 값은 유지한다", () => {
    const { ui, input } = mountRoom({ initialRoomCode: roomCode });
    ui.showSetup();
    expect(input("room-code-input").value).toBe(roomCode);
    ui.setMode("solo");
    ui.showSetup();
    const code = input("room-code-input");
    expect(code.value).toBe("");
    code.value = " USER42 ";
    code.dispatchEvent(new Event("input"));
    ui.setMode("solo");
    ui.showSetup();
    expect(input("room-code-input").value).toBe(" USER42 ");
  });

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
    expect(name.closest("label")?.nextElementSibling).toBe(button("create-room"));
    expect(button("create-room").classList).toContain("bg-ink");
    expect(code.classList).toContain("font-mono");
    expect(input("room-code-input").value).toBe(" abc1 ");
    expect(document.activeElement).toBe(code);
    expect(code.closest("label")?.textContent).toBe(ko.roomCode);
    expect(code.placeholder).toBe(ko.roomCodePlaceholder);
    const joinRow = button("join-room").parentElement;
    expect(joinRow?.previousElementSibling).toBe(button("create-room"));
    expect(joinRow?.classList).toContain("holdem-p2p-row");
    expect(joinRow?.classList).toContain("border-t");
    expect(joinRow?.classList).toContain("border-line");
    expect(joinRow?.classList).toContain("pt-4");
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

    expect(find("p2p-room")?.querySelector("h2")?.textContent).toBe(ko.lobbyTitle);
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
    expect(find("p2p-ended")?.querySelector("h2")?.textContent).toBe(ko.endedTitle);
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
    expect(button("leave-room").parentElement?.classList).not.toContain(holdemSurfaces.hideInLobby);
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

    const copy = button("lobby-copy");
    copy.focus();
    ui.showRoom(lobby);
    expect(document.activeElement).toBe(copy);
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

  it("해산 확인 중 초대 링크 복사가 실패해도 취소 버튼에 포커스를 유지한다", () => {
    const { ui, button, input } = mountRoom();
    ui.showRoom(lobby);
    button("p2p-close").click();
    const cancel = button("p2p-disband-cancel");
    expect(document.activeElement).toBe(cancel);
    const invite = input("invite-url");
    invite.setSelectionRange(0, 0);

    ui.selectInviteInput();

    expect(document.activeElement).toBe(cancel);
    expect(invite.selectionEnd).toBe(0);
  });

  it("규칙이 열린 채 초대 링크 복사가 실패하면 입력란만 도구 모음에 표시한다", () => {
    const { ui, button, input, toolbarExtra } = mountRoom({ isRulesOpen: () => true });
    ui.showRoom(lobby);
    ui.showLiveBar({ roomCode, isHost: true });
    const focused = button("mode-p2p");
    focused.focus();

    ui.selectInviteInput();

    const invite = input("invite-url");
    expect(toolbarExtra.contains(invite)).toBe(true);
    expect(document.activeElement).toBe(focused);
    expect(invite.selectionStart).toBe(invite.selectionEnd);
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

  it("로비에서는 중복 툴바를 숨기고 매치가 시작되면 같은 버튼으로 즉시 나간다", () => {
    const { ui, callbacks, toolbarExtra, button } = mountRoom();
    ui.showRoom(lobby);
    const bar = toolbarExtra.querySelector(".holdem-p2p-bar");
    const leave = button("leave-room");
    expect(bar?.classList).toContain(holdemSurfaces.hideInLobby);
    expect(bar?.hasAttribute("data-lobby-hidden")).toBe(true);
    expect(bar?.contains(button("copy-invite"))).toBe(true);
    expect(bar?.contains(leave)).toBe(true);

    ui.showLiveBar(lobby);
    expect(bar?.hasAttribute("data-lobby-hidden")).toBe(false);
    expect(ui.isOverlayOpen()).toBe(false);
    expect(button("leave-room")).toBe(leave);
    leave.click();
    expect(callbacks.onLeaveRoom).toHaveBeenCalledExactlyOnceWith();
  });

  it("모드 전환 버튼 다음에 방 바를 왼쪽부터 배치하고 경고 배너는 별도 줄에 둔다", () => {
    const { ui, toolbarExtra, find } = mountRoom();
    ui.showLiveBar({ roomCode, isHost: true, notice: labels.relayWarning });
    const bar = toolbarExtra.querySelector(".holdem-p2p-bar");
    expect(Array.from(toolbarExtra.children)).toEqual([find("mode-switch"), bar]);
    expect(find("mode-switch")?.classList).not.toContain("max-sm:w-full");
    expect(bar?.classList).not.toContain("justify-end");
    expect(bar?.classList).toContain("max-sm:w-full");
    expect(bar?.lastElementChild).toBe(find("p2p-live-banner"));
    expect(find("p2p-live-banner")?.classList).toContain("flex-[1_1_100%]");

    ui.setMode("solo");
    expect(Array.from(toolbarExtra.children)).toEqual([find("mode-switch")]);
  });

  it.each([
    ["room-full", labels.roomFull],
    ["match-in-progress", labels.matchInProgress],
  ])("%s 참가 거절과 호스트 연결 종료를 언어 전환 후에도 제목으로 구분한다", (_, message) => {
    const { ui, find } = mountRoom();
    const ko = getHoldemLabels("ko").p2p;
    ui.showEnded("", message, "rejected");
    expect(find("p2p-ended")?.querySelector("h2")?.textContent).toBe(labels.title);
    ui.setLocale(ko);
    expect(find("p2p-ended")?.querySelector("h2")?.textContent).toBe(ko.title);

    ui.showEnded("", ko.hostDisconnected, "host-disconnected");
    expect(find("p2p-ended")?.querySelector("h2")?.textContent).toBe(ko.endedTitle);
    ui.setLocale(labels);
    expect(find("p2p-ended")?.querySelector("h2")?.textContent).toBe(labels.endedTitle);
  });

  it("종료 카드에서만 상태와 경고를 헤더와 복귀 버튼 행 사이에 배치한다", () => {
    const { ui, stageOverlay, button, find } = mountRoom();
    ui.showEnded(labels.hostDisconnected, labels.sendWarning);
    const ended = find("p2p-ended");
    const status = stageOverlay.querySelector('[role="status"]');
    const alert = stageOverlay.querySelector('[role="alert"]');
    const setup = button("back-setup");
    const solo = button("back-solo");
    const actions = setup.parentElement;
    expect(ended?.querySelector("h2")?.textContent).toBe(labels.endedTitle);
    expect(ended?.querySelector("header")?.nextElementSibling).toBe(status);
    expect(status?.nextElementSibling).toBe(alert);
    expect(alert?.nextElementSibling).toBe(actions);
    expect(actions?.classList).toContain("flex");
    expect(actions?.classList).toContain("flex-wrap");
    expect(actions?.classList).toContain("*:flex-auto");
    expect(setup.nextElementSibling).toBe(solo);
    expect(setup.classList).toContain("bg-ink");
    expect(solo.classList).toContain("bg-elevated");

    ui.showSetup();
    expect(find("p2p-lobby")?.lastElementChild).toBe(alert);
    expect(alert?.previousElementSibling).toBe(status);
    ui.showRoom(lobby);
    expect(find("p2p-room")?.lastElementChild).toBe(alert);
    expect(alert?.previousElementSibling).toBe(status);
    ui.showEnded(labels.hostDisconnected);
    expect(alert?.nextElementSibling).toBe(actions);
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
