// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { SoloMatchSession } from "../engine/solo-match-session.ts";
import { createSoundPlayer } from "../testing/create-sound-player.ts";
import { HoldemApp, type HoldemAppOptions } from "./holdem-app.ts";
import { HoldemP2pController } from "./holdem-p2p-controller.ts";
import { HoldemTableUi } from "./holdem-table-ui.ts";

describe("HoldemApp", () => {
  it("테이블을 마운트하고 두 번 종료해도 각 자원을 역순으로 한 번만 정리한다", () => {
    const container = document.createElement("div");
    const unsubscribe = vi.fn<() => void>();
    using disposeRoom = vi.spyOn(HoldemP2pController.prototype, "dispose");
    using disposeSolo = vi.spyOn(SoloMatchSession.prototype, "dispose");
    using disposeTable = vi.spyOn(HoldemTableUi.prototype, "dispose");
    const app = new HoldemApp(container, { subscribeLocale: () => unsubscribe });
    onTestFinished(() => app.dispose());

    expect(container.querySelector(".holdem-app")).not.toBeNull();
    expect(container.querySelectorAll(".holdem-seat")).toHaveLength(2);

    app.dispose();
    app.dispose();

    expect(container.childElementCount).toBe(0);
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(disposeRoom).toHaveBeenCalledOnce();
    expect(disposeSolo).toHaveBeenCalledOnce();
    expect(disposeTable).toHaveBeenCalledOnce();
    expect(unsubscribe).toHaveBeenCalledBefore(disposeRoom);
    expect(disposeRoom).toHaveBeenCalledBefore(disposeSolo);
    expect(disposeSolo).toHaveBeenCalledBefore(disposeTable);
  });

  it("P2P 닉네임 생성에 실패하면 솔로 세션, 테이블 순으로 정리하고 원래 오류를 던진다", () => {
    const container = document.createElement("div");
    const nicknameError = new Error("닉네임 생성 실패");
    const sound = createSoundPlayer();
    const tablesAtClose: (Element | null)[] = [];

    let failure: unknown;
    try {
      const app = new HoldemApp(container, {
        sound,
        generateNickname() {
          throw nicknameError;
        },
        onEvent(event) {
          if (event.type === "session-closed" && event.scope === "solo") {
            const table = container.querySelector(".holdem-app");
            tablesAtClose.push(table);
            table?.dispatchEvent(new Event("pointerdown"));
          }
        },
      });
      onTestFinished(() => app.dispose());
    } catch (error) {
      failure = error;
    }

    expect(failure).toBe(nicknameError);
    expect(tablesAtClose).toHaveLength(1);
    const [table] = tablesAtClose;
    expect.assert(table !== null);
    expect(sound.unlock).toHaveBeenCalledOnce();
    expect(container.childElementCount).toBe(0);

    table.dispatchEvent(new Event("pointerdown"));
    expect(sound.unlock).toHaveBeenCalledOnce();
  });

  it("언어 구독에 실패하면 확보한 자원을 역순으로 정리하고 초기화 오류부터 전달한다", () => {
    const container = document.createElement("div");
    const subscriptionError = new Error("언어 구독 실패");
    const sessionError = new Error("세션 종료 알림 실패");
    const soundError = new Error("효과음 취소 실패");
    const sound = createSoundPlayer();
    using disposeRoom = vi.spyOn(HoldemP2pController.prototype, "dispose");
    using disposeSolo = vi.spyOn(SoloMatchSession.prototype, "dispose");
    using disposeTable = vi.spyOn(HoldemTableUi.prototype, "dispose");

    let failure: unknown;
    try {
      const app = new HoldemApp(container, {
        sound,
        subscribeLocale() {
          sound.cancelPending.mockImplementationOnce(() => {
            throw soundError;
          });
          throw subscriptionError;
        },
        onEvent(event) {
          if (event.type === "session-closed") {
            throw sessionError;
          }
        },
      });
      onTestFinished(() => app.dispose());
    } catch (error) {
      failure = error;
    }

    expect.assert(failure instanceof AggregateError);
    expect(failure.errors).toHaveLength(3);
    expect(failure.errors[0]).toBe(subscriptionError);
    expect(failure.errors[1]).toBe(sessionError);
    expect(failure.errors[2]).toBe(soundError);
    expect(disposeRoom).toHaveBeenCalledBefore(disposeSolo);
    expect(disposeSolo).toHaveBeenCalledBefore(disposeTable);
    expect(container.childElementCount).toBe(0);
  });

  it("구독 해제만 실패하면 원래 오류를 던지고 다시 종료해도 정리를 반복하지 않는다", () => {
    const container = document.createElement("div");
    const failure = new Error("구독 해제 실패");
    const unsubscribe = vi.fn<() => void>(() => {
      throw failure;
    });
    const app = new HoldemApp(container, { subscribeLocale: () => unsubscribe });
    onTestFinished(() => app.dispose());

    let thrown: unknown;
    try {
      app.dispose();
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBe(failure);
    expect(container.childElementCount).toBe(0);
    app.dispose();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("종료한 뒤 늦게 도착한 언어 변경 알림은 방과 테이블에 전달하지 않는다", () => {
    const container = document.createElement("div");
    const subscribeLocale = vi.fn<NonNullable<HoldemAppOptions["subscribeLocale"]>>(() => () => {});
    const app = new HoldemApp(container, { subscribeLocale });
    onTestFinished(() => app.dispose());
    const [[changeLocale]] = subscribeLocale.mock.calls;
    using setRoomLocale = vi.spyOn(HoldemP2pController.prototype, "setLocale");
    using setTableLocale = vi.spyOn(HoldemTableUi.prototype, "setLocale");

    changeLocale("ko");
    expect(container.querySelector(".holdem-hand")?.textContent).toBe("핸드 #1");

    app.dispose();
    changeLocale("en");

    expect(setRoomLocale).toHaveBeenCalledExactlyOnceWith("ko");
    expect(setTableLocale).toHaveBeenCalledExactlyOnceWith("ko");
    expect(container.childElementCount).toBe(0);
  });
});
