import { describe, expect, it, onTestFinished, vi } from "vitest";

import { HoldemInviteCopy } from "./holdem-invite-copy.ts";

const invitation = "https://example.com/holdem?room=PLAY23";
const koreanInvitation = "https://example.com/ko/holdem?room=PLAY23";

/** 브라우저 없이 초대 링크와 복사 표시, 직접 선택 요청을 관찰합니다. */
function setup() {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });

  let url = invitation;
  const room = {
    getInviteUrl: () => url,
    setInviteUrl: (next: string) => {
      url = next;
    },
    setCopied: vi.fn<(isCopied: boolean) => void>(),
    selectInviteInput: vi.fn<() => void>(),
  };
  const getLocationUrl = vi.fn<() => string>(() => "https://example.com/holdem#local");
  const copyText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
  const onFailure = vi.fn<(error: unknown) => void>();
  const invite = new HoldemInviteCopy({ room, getLocationUrl, copyText, onFailure });
  onTestFinished(() => invite.reset());

  return { invite, room, getLocationUrl, copyText, onFailure };
}

describe("HoldemInviteCopy", () => {
  it("같은 링크를 다시 복사하면 마지막 성공 시점부터 1.5초 동안 표시한다", async () => {
    const { invite, room, copyText } = setup();
    await invite.copy();
    await vi.advanceTimersByTimeAsync(1000);
    await invite.copy();
    await vi.advanceTimersByTimeAsync(1499);

    expect(copyText.mock.calls).toEqual([[invitation], [invitation]]);
    expect(room.setCopied).toHaveBeenLastCalledWith(true);

    await vi.advanceTimersByTimeAsync(1);

    expect(room.setCopied).toHaveBeenLastCalledWith(false);
  });

  it("다음 요청이 대기 중이어도 이전 성공 표시는 만료되고 새 요청이 성공하면 다시 표시한다", async () => {
    const { invite, room, copyText } = setup();
    await invite.copy();
    const pending = Promise.withResolvers<void>();
    copyText.mockReturnValueOnce(pending.promise);
    const next = invite.copy();

    try {
      await vi.advanceTimersByTimeAsync(1500);
      expect(room.setCopied).toHaveBeenLastCalledWith(false);
    } finally {
      pending.resolve();
      await next;
    }

    expect(room.setCopied).toHaveBeenLastCalledWith(true);
  });

  it("같은 링크의 이전 요청이 늦게 실패하면 진단만 남기고 최신 성공 표시를 유지한다", async () => {
    const { invite, room, copyText, onFailure } = setup();
    const pending = Promise.withResolvers<void>();
    const failure = new Error("Permission denied");
    copyText.mockReturnValueOnce(pending.promise);
    const first = invite.copy();

    try {
      await invite.copy();
    } finally {
      pending.reject(failure);
      await first;
    }

    expect(onFailure).toHaveBeenCalledWith(failure);
    expect(room.selectInviteInput).not.toHaveBeenCalled();
    expect(room.setCopied).toHaveBeenLastCalledWith(true);
  });

  it("최신 요청이 실패하면 링크를 선택하고 이전 요청의 뒤늦은 성공을 무시한다", async () => {
    const { invite, room, copyText, onFailure } = setup();
    const pending = Promise.withResolvers<void>();
    const failure = new Error("Permission denied");
    copyText.mockReturnValueOnce(pending.promise).mockRejectedValueOnce(failure);
    const first = invite.copy();

    try {
      await invite.copy();
    } finally {
      pending.resolve();
      await first;
    }

    expect(onFailure).toHaveBeenCalledWith(failure);
    expect(room.selectInviteInput).toHaveBeenCalledOnce();
    expect(room.setCopied).toHaveBeenLastCalledWith(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("같은 초대 URL은 성공 표시를 유지하고 언어 경로가 바뀌면 타이머까지 지운다", async () => {
    const { invite, room, getLocationUrl, copyText } = setup();
    await invite.copy();
    invite.updateUrl("PLAY23");
    expect(room.setCopied).toHaveBeenLastCalledWith(true);

    getLocationUrl.mockReturnValue("https://example.com/ko/holdem");
    invite.updateUrl("PLAY23");

    expect(room.getInviteUrl()).toBe(koreanInvitation);
    expect(room.setCopied).toHaveBeenLastCalledWith(false);
    expect(vi.getTimerCount()).toBe(0);

    await invite.copy();
    expect(copyText).toHaveBeenLastCalledWith(koreanInvitation);
  });

  it("언어를 바꿨다가 원래 주소로 돌아와도 이전 실패로 링크를 선택하지 않는다", async () => {
    const { invite, room, getLocationUrl, copyText, onFailure } = setup();
    const failure = new Error("Permission denied");
    copyText.mockRejectedValueOnce(failure);
    const request = invite.copy();

    getLocationUrl.mockReturnValueOnce("https://example.com/ko/holdem");
    invite.updateUrl("PLAY23");
    invite.updateUrl("PLAY23");
    await request;

    expect(room.getInviteUrl()).toBe(invitation);
    expect(onFailure).toHaveBeenCalledWith(failure);
    expect(room.selectInviteInput).not.toHaveBeenCalled();
  });

  it("방에서 링크가 직접 바뀌어도 이전 복사 결과를 표시하지 않는다", async () => {
    const { invite, room } = setup();
    const request = invite.copy();

    room.setInviteUrl(koreanInvitation);
    await request;

    expect(room.setCopied).not.toHaveBeenCalled();
  });

  it("방을 초기화하면 성공 타이머를 취소하고 같은 주소의 대기 중인 복사도 무효화한다", async () => {
    const { invite, room } = setup();
    await invite.copy();
    const request = invite.copy();

    invite.reset();
    await request;

    expect(room.setCopied).toHaveBeenLastCalledWith(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
