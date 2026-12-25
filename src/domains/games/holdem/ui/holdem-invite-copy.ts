import { buildRoomInviteUrl } from "../net/build-room-invite-url.ts";
import type { HoldemRoomUi } from "./holdem-room-ui.ts";

/** 초대 링크를 표시할 방과 클립보드 복사에 필요한 동작을 제공합니다. */
interface HoldemInviteCopyOptions {
  readonly room: Pick<
    HoldemRoomUi,
    "getInviteUrl" | "setInviteUrl" | "setCopied" | "selectInviteInput"
  >;
  readonly getLocationUrl?: () => string;
  readonly copyText?: (text: string) => Promise<void>;
  readonly onFailure: (error: unknown) => void;
}

/** 클립보드를 사용할 수 없으면 수동 복사로 전환하도록 Promise를 거부합니다. */
async function copyInvitation(text: string) {
  if (navigator.clipboard === undefined) {
    throw new Error("Clipboard unavailable.");
  }

  await navigator.clipboard.writeText(text);
}

/** 로비와 경기 화면에서 공유하는 초대 링크와 복사 결과 표시를 관리합니다. */
export class HoldemInviteCopy {
  readonly #room: HoldemInviteCopyOptions["room"];
  readonly #getLocationUrl: () => string;
  readonly #copyText: (text: string) => Promise<void>;
  readonly #onFailure: (error: unknown) => void;
  #copyGeneration = 0;
  #copyTimer: ReturnType<typeof setTimeout> | undefined;

  /** 주소와 복사 함수를 생략하면 브라우저의 현재 주소와 클립보드를 사용합니다. */
  constructor({ room, getLocationUrl, copyText, onFailure }: HoldemInviteCopyOptions) {
    this.#room = room;
    this.#getLocationUrl = getLocationUrl ?? (() => window.location.href);
    this.#copyText = copyText ?? copyInvitation;
    this.#onFailure = onFailure;
  }

  /** 현재 주소와 방 코드로 만든 초대 링크가 바뀔 때만 이전 복사 결과를 무효화합니다. */
  updateUrl(roomCode: string): void {
    const inviteUrl = buildRoomInviteUrl(this.#getLocationUrl(), roomCode);

    if (inviteUrl !== this.#room.getInviteUrl()) {
      this.#room.setInviteUrl(inviteUrl);
      this.reset();
    }
  }

  /** 복사 표시와 타이머를 지우고 같은 링크로 돌아와도 이전 요청의 결과를 무시합니다. */
  reset(): void {
    this.#copyGeneration++;
    clearTimeout(this.#copyTimer);
    this.#copyTimer = undefined;
    this.#room.setCopied(false);
  }

  /**
   * 현재 링크의 마지막 복사 요청에만 1.5초 동안 성공을 표시하거나 수동 복사를 위해 링크를 선택합니다.
   *
   * @remarks
   * 무효화된 요청도 실패하면 진단을 위해 `onFailure`에 오류를 전달합니다.
   */
  async copy(): Promise<void> {
    const generation = ++this.#copyGeneration;
    const inviteUrl = this.#room.getInviteUrl();
    const isCurrentInvite = () =>
      generation === this.#copyGeneration && this.#room.getInviteUrl() === inviteUrl;

    try {
      await this.#copyText(inviteUrl);

      if (isCurrentInvite()) {
        clearTimeout(this.#copyTimer);
        this.#room.setCopied(true);
        // 다음 요청이 대기 중이어도 이전 성공 표시의 유효 시간은 연장하지 않습니다.
        this.#copyTimer = setTimeout(() => {
          this.#copyTimer = undefined;
          this.#room.setCopied(false);
        }, 1500);
      }
    } catch (error) {
      if (isCurrentInvite()) {
        this.reset();
        this.#room.selectInviteInput();
      }

      this.#onFailure(error);
    }
  }
}
