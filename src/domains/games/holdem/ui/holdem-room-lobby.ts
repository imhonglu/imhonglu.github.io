// cspell:words labelledby
import type { LobbySeatInfo } from "../types/p2p-protocol.ts";
import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import { createRoomCard } from "./create-room-card.ts";
import type { HoldemP2pLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";
import { holdemTypography } from "./holdem-typography.ts";
import { renderInviteQr } from "./render-invite-qr.ts";

let nextDisbandMessageId = 0;

/** 현재 사용자에게 표시할 로비 내용과 사용자 권한을 정의합니다. */
export interface HoldemRoomLobbyState {
  readonly roomCode: string;
  readonly inviteUrl: string;
  readonly isHost: boolean;
  readonly seats: readonly LobbySeatInfo[];
  readonly selfPeerId: string;
  readonly canAddBot: boolean;
  readonly canRemoveBot: boolean;
  readonly canStartMatch: boolean;
  readonly status: string;
  readonly alert?: string;
}

/** 로비에서 방 컨트롤러로 전달할 요청입니다. */
export interface HoldemRoomLobbyCallbacks {
  readonly onAddBot: () => void;
  readonly onRemoveBot: () => void;
  readonly onStartMatch: () => void;
  readonly onLeaveRoom: () => void;
  readonly onCopyInvite: () => void;
}

/** 로비 버튼의 동작과 이벤트 리스너를 해제할 신호를 지정합니다. */
export interface HoldemRoomLobbyOptions {
  readonly callbacks: HoldemRoomLobbyCallbacks;
  readonly signal: AbortSignal;
  /** 닫기 버튼 클릭(게스트) 또는 호스트 방 해산 확인 승인 시 솔로 복귀를 요청합니다. */
  readonly onCloseToSolo: () => void;
  /** 규칙 모달이 위에 열려 있는 동안 포커스를 빼앗지 않도록 확인합니다. */
  readonly isRulesOpen?: () => boolean;
}

type SeatTagKey = "roleHost" | "botBadge" | "youBadge";

const seatTag = `holdem-p2p-tag rounded-full bg-panel px-2.5 text-ink border border-line-strong py-1 ${holdemTypography.microLabel}`;

/** 방 코드와 초대 행, 참가자 목록, 호스트와 게스트의 조작 버튼을 관리합니다. */
export class HoldemRoomLobby {
  /** 방 오버레이에 표시할 로비 카드입니다. */
  readonly element: HTMLElement;
  #labels?: HoldemP2pLabels;
  readonly #seatTags = new Map<HTMLSpanElement, SeatTagKey>();
  readonly #roomTitle: HTMLHeadingElement;
  readonly #closeButton: HTMLButtonElement;
  readonly #onCloseToSolo: () => void;
  readonly #isRulesOpen: () => boolean;
  #isHost = false;
  #isDisbandConfirmOpen = false;
  readonly #disbandBanner = createElement(
    "div",
    "holdem-p2p-disband-confirm grid gap-3 rounded-md border-s-3 border-danger bg-danger-surface p-3 text-sm",
    "",
    "p2p-disband-confirm",
  );
  readonly #disbandMessage = createElement("p", "font-semibold text-danger break-keep");
  readonly #disbandConfirm: HTMLButtonElement;
  readonly #disbandCancel: HTMLButtonElement;
  readonly #roomCode = createElement(
    "strong",
    "holdem-p2p-code font-mono text-h1 leading-tight font-bold tracking-widest",
    "",
    "lobby-room-code",
  );
  readonly #inviteRow: HTMLDivElement;
  #inviteUrl = "";
  #qrSvg: SVGElement | null = null;
  readonly #qr = createElement(
    "figure",
    "holdem-p2p-qr flex flex-col items-center gap-1.5 rounded-lg border border-line bg-panel p-3 text-center",
    "",
    "invite-qr",
  );
  readonly #qrSlot = createElement("div", "holdem-p2p-qr-code flex items-center justify-center");
  readonly #qrCaption = createElement(
    "figcaption",
    "holdem-p2p-qr-hint text-xs/[1.4] text-ink-muted",
  );
  readonly #seatsHeading = createElement(
    "strong",
    `holdem-p2p-heading ${holdemTypography.panelTitle}`,
  );
  readonly #seats = createElement("ol", "holdem-p2p-seats mt-2 grid gap-1.5", "", "lobby-seats");
  readonly #add: HTMLButtonElement;
  readonly #remove: HTMLButtonElement;
  readonly #start: HTMLButtonElement;
  readonly #copy: HTMLButtonElement;
  readonly #leave: HTMLButtonElement;

  /** 방 UI와 함께 클릭 리스너를 해제하도록 로비 카드를 구성합니다. */
  constructor({
    callbacks,
    signal,
    onCloseToSolo,
    isRulesOpen = () => false,
  }: HoldemRoomLobbyOptions) {
    this.#onCloseToSolo = onCloseToSolo;
    this.#isRulesOpen = isRulesOpen;
    const card = createRoomCard({
      testId: "p2p-room",
      closeLabel: "",
      onClose: () => this.requestClose(),
      signal,
    });
    this.element = card.element;
    this.#roomTitle = card.title;
    this.#closeButton = card.closeButton;
    this.#inviteRow = createElement("div", holdemSurfaces.roomRow);

    const { onCopyInvite, onAddBot, onRemoveBot, onStartMatch, onLeaveRoom } = callbacks;
    const common = { signal, label: "" };
    this.#disbandConfirm = createHoldemButton({
      ...common,
      testId: "p2p-disband-confirm-action",
      className: `holdem-p2p-disband-confirm-action ${holdemButtons.base} min-h-[44px] min-w-0 rounded-lg border border-danger bg-danger px-3 font-semibold text-canvas enabled:hover:border-danger enabled:hover:shadow-none`,
      onClick: () => {
        this.resetDisbandConfirm();
        onCloseToSolo();
      },
    });
    // Tailwind가 같은 우선순위의 먹색 테두리 규칙을 위험색보다 나중에 출력합니다.
    this.#disbandConfirm.classList.remove("enabled:hover:border-ink");
    this.#disbandCancel = createHoldemButton({
      ...common,
      testId: "p2p-disband-cancel",
      className: `holdem-p2p-disband-cancel ${holdemButtons.compactSecondary}`,
      onClick: () => this.dismissDisbandConfirm(),
    });
    const disbandActions = createElement("div", holdemSurfaces.compactRow);
    disbandActions.append(this.#disbandConfirm, this.#disbandCancel);
    this.#disbandBanner.hidden = true;
    this.#disbandBanner.setAttribute("role", "group");
    this.#disbandMessage.id = `holdem-p2p-disband-message-${++nextDisbandMessageId}`;
    this.#disbandBanner.setAttribute("aria-labelledby", this.#disbandMessage.id);
    this.#disbandBanner.append(this.#disbandMessage, disbandActions);

    this.#copy = createHoldemButton({
      ...common,
      className: `holdem-lobby-copy ${holdemButtons.secondary}`,
      testId: "lobby-copy",
      onClick: onCopyInvite,
    });
    this.#inviteRow.append(this.#copy);
    this.#qr.hidden = true;
    this.#qr.append(this.#qrSlot, this.#qrCaption);

    this.#add = createHoldemButton({
      ...common,
      className: `holdem-add-bot ${holdemButtons.secondary}`,
      testId: "add-bot",
      onClick: onAddBot,
    });
    this.#remove = createHoldemButton({
      ...common,
      className: `holdem-remove-bot ${holdemButtons.secondary}`,
      testId: "remove-bot",
      onClick: onRemoveBot,
    });
    this.#start = createHoldemButton({
      ...common,
      className: `holdem-start-match holdem-p2p-primary ${holdemButtons.primary}`,
      testId: "start-match",
      onClick: onStartMatch,
    });
    this.#leave = createHoldemButton({
      ...common,
      className: `holdem-lobby-leave ${holdemButtons.secondary}`,
      testId: "lobby-leave",
      onClick: onLeaveRoom,
    });

    const actions = createElement(
      "div",
      "holdem-p2p-actions flex flex-wrap items-center gap-2 *:flex-auto max-sm:gap-1.5 max-sm:*:basis-[45%] max-sm:*:px-2",
    );
    actions.append(this.#add, this.#remove, this.#start, this.#leave);
    this.element.append(
      this.#disbandBanner,
      this.#roomCode,
      this.#inviteRow,
      this.#qr,
      this.#seatsHeading,
      this.#seats,
      actions,
    );
  }

  /** 로비에 진입할 때 포커스를 받을 닫기 버튼입니다. */
  get closeButton(): HTMLButtonElement {
    return this.#closeButton;
  }

  /** Escape로 먼저 취소할 방 해산 확인창이 열려 있는지 반환합니다. */
  isDisbandConfirmOpen(): boolean {
    return this.#isDisbandConfirmOpen;
  }

  /** 게스트는 바로 솔로로 돌아가고 호스트는 방 해산 여부를 확인합니다. */
  requestClose(): void {
    if (!this.#isHost) {
      this.#onCloseToSolo();
      return;
    }

    this.#isDisbandConfirmOpen = true;
    this.#disbandBanner.hidden = false;
    if (!this.#isRulesOpen()) {
      this.#disbandCancel.focus();
    }
  }

  /** 방 해산을 취소하고 로비 닫기 버튼으로 포커스를 되돌립니다. */
  dismissDisbandConfirm(options?: { readonly canRestoreFocus?: boolean }): void {
    if (!this.#isDisbandConfirmOpen) {
      return;
    }

    this.resetDisbandConfirm();
    if (options?.canRestoreFocus !== false && !this.#isRulesOpen()) {
      this.#closeButton.focus();
    }
  }

  /** 화면이나 권한이 바뀔 때 포커스를 옮기지 않고 해산 확인창을 닫습니다. */
  resetDisbandConfirm(): void {
    this.#isDisbandConfirmOpen = false;
    this.#disbandBanner.hidden = true;
  }

  /** 경기 중 직접 복사에 쓴 입력란을 로비의 복사 버튼 앞으로 되돌립니다. */
  attachInviteField(field: HTMLLabelElement): void {
    if (field.parentElement !== this.#inviteRow) {
      this.#inviteRow.prepend(field);
    }
  }

  /** 경기 중 도구 모음과 같은 복사 결과 문구를 표시합니다. */
  setCopyLabel(text: string): void {
    this.#copy.textContent = text;
  }

  /** 같은 초대 링크의 QR 코드를 재사용하고 생성에 실패하면 숨겼다가 다음 요청에 재시도합니다. */
  setInviteUrl(url: string): void {
    const trimmed = url.trim();

    if (trimmed === this.#inviteUrl) {
      return;
    }

    const svg = renderInviteQr({ url: trimmed, label: this.#labels?.inviteQrLabel ?? "" });
    this.#inviteUrl = svg === null ? "" : trimmed;
    this.#qrSvg = svg;

    if (svg === null) {
      this.#qrSlot.replaceChildren();
      this.#qr.hidden = true;

      return;
    }

    this.#qrSlot.replaceChildren(svg);
    this.#qr.hidden = false;
  }

  /** 로비 제목과 초대 안내, 조작 버튼, 현재 참가자의 배지를 새 언어로 표시합니다. */
  setLocale(labels: HoldemP2pLabels): void {
    this.#labels = labels;
    this.#roomTitle.textContent = labels.roomCode;
    this.#closeButton.textContent = labels.close;
    this.#disbandMessage.textContent = labels.disbandConfirmMessage;
    this.#disbandConfirm.textContent = labels.disbandConfirmAction;
    this.#disbandCancel.textContent = labels.disbandCancelAction;
    this.#copy.textContent = labels.copyInvite;
    this.#qrCaption.textContent = labels.inviteQrHint;
    this.#qrSvg?.setAttribute("aria-label", labels.inviteQrLabel);
    this.#seatsHeading.textContent = labels.seatsHeading;
    this.#add.textContent = labels.addBot;
    this.#remove.textContent = labels.removeBot;
    this.#start.textContent = labels.startMatch;
    this.#leave.textContent = labels.leaveRoom;

    for (const [tag, key] of this.#seatTags) {
      tag.textContent = labels[key];
    }
  }

  /** 방 코드와 초대 QR 코드, 참가자별 배지, 호스트 권한에 따른 버튼 상태를 갱신합니다. */
  render(state: HoldemRoomLobbyState, labels: HoldemP2pLabels): void {
    const { roomCode, seats, selfPeerId, isHost } = state;
    this.#isHost = isHost;
    if (!isHost && this.#isDisbandConfirmOpen) {
      const isFocusInsideBanner = this.#disbandBanner.contains(document.activeElement);
      this.dismissDisbandConfirm({ canRestoreFocus: isFocusInsideBanner });
    }

    this.#seatTags.clear();

    if (this.#labels !== labels) {
      this.setLocale(labels);
    }

    this.setInviteUrl(state.inviteUrl);
    this.#roomCode.textContent = roomCode;
    this.#seats.replaceChildren();

    for (const seat of seats) {
      const item = createElement(
        "li",
        "holdem-p2p-seat flex flex-wrap items-center gap-2 rounded-md bg-panel px-2.5 py-1.5",
      );
      item.append(createElement("strong", "holdem-p2p-name flex-[1_1_6rem]", seat.name));

      if (seat.isHost) {
        item.append(this.#createTag("roleHost", labels));
      }

      if (seat.kind === "bot") {
        item.append(this.#createTag("botBadge", labels));
      }

      if (seat.id === selfPeerId) {
        item.append(this.#createTag("youBadge", labels));
      }

      this.#seats.append(item);
    }

    for (const control of [this.#add, this.#remove, this.#start]) {
      control.hidden = !isHost;
    }

    this.#add.disabled = !state.canAddBot;
    this.#remove.disabled = !state.canRemoveBot;
    this.#start.disabled = !state.canStartMatch;
  }

  /** 언어 전환 시 참가자 행을 교체하지 않고 배지 문구만 갱신할 수 있도록 기억합니다. */
  #createTag(key: SeatTagKey, labels: HoldemP2pLabels) {
    const tag = createElement("span", seatTag, labels[key]);
    this.#seatTags.set(tag, key);

    return tag;
  }
}
