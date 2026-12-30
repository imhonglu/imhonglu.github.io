import { MIN_SEATS } from "../constants/holdem.ts";
import type { GuestSessionSnapshot } from "../net/guest-match-session.ts";
import type { HostSessionSnapshot } from "../net/host-match-session.ts";
import type { LegalActions, SeatTableView } from "../types/game.ts";
import type { HoldemP2pLabels } from "./get-holdem-labels.ts";
import { getP2pWarningKey } from "./get-p2p-warning-key.ts";
import type { HoldemRoomLobbyState } from "./holdem-room-lobby.ts";
import type { HoldemRoomLiveBarState } from "./holdem-room-ui.ts";
import type { HoldemTableRenderOptions } from "./holdem-table-ui.ts";

/** 게스트의 방 이용이 끝난 원인에 따라 안내 제목을 구분합니다. */
export type EndedRoomReason = "host-disconnected" | "rejected";

/** 방 화면별로 표시할 안내와 경기 중 테이블에 전달할 상태입니다. */
export type RoomScreenState =
  | {
      readonly kind: "ended";
      readonly reason: EndedRoomReason;
      readonly message: string;
    }
  | { readonly kind: "lobby"; readonly lobby: Required<HoldemRoomLobbyState> }
  | {
      readonly kind: "live";
      readonly bar: Required<HoldemRoomLiveBarState>;
      readonly view: SeatTableView;
      readonly legalActions: LegalActions;
      readonly options: Required<
        Pick<
          HoldemTableRenderOptions,
          | "isSoloControlsVisible"
          | "canAdvanceHand"
          | "canStartNewMatch"
          | "canRematch"
          | "canReturnToLobby"
          | "waitingMessage"
          | "statusMessage"
        >
      >;
    };

/**
 * 호스트와 게스트의 스냅샷에서 종료 안내, 로비 또는 진행 중인 경기 화면을 결정합니다.
 *
 * @remarks
 * 이전 화면의 오버레이 여부에 따른 효과음 취소와 새 핸드 연출은 컨트롤러가 결정합니다.
 */
export function describeRoomScreen(
  snapshot: HostSessionSnapshot | GuestSessionSnapshot,
  labels: HoldemP2pLabels,
  inviteUrl: string,
): RoomScreenState {
  const { view, legalActions, error, roomCode, lobby, selfPeerId } = snapshot;
  const guest = "connectionState" in snapshot ? snapshot : null;
  const isHost = guest === null;
  const notice = guest?.notice?.code;

  if (guest?.connectionState === "host-disconnected" || guest?.connectionState === "rejected") {
    const message =
      notice === "room-full"
        ? labels.roomFull
        : notice === "match-in-progress"
          ? labels.matchInProgress
          : labels.hostDisconnected;

    return { kind: "ended", reason: guest.connectionState, message };
  }

  const alert = error ? labels[getP2pWarningKey(error.code)] : "";
  const seats = lobby?.seats ?? [];
  const canStartMatch = seats.length >= MIN_SEATS;

  if (view === null || legalActions === null) {
    const status = isHost
      ? canStartMatch
        ? ""
        : labels.needMorePlayers
      : lobby === null
        ? labels.searchingHost
        : labels.waitingForHost;

    return {
      kind: "lobby",
      lobby: {
        roomCode,
        inviteUrl,
        isHost,
        seats,
        selfPeerId,
        canAddBot: seats.length !== lobby?.maxSeats,
        canRemoveBot: seats.some(({ kind }) => kind === "bot"),
        canStartMatch,
        status,
        alert,
      },
    };
  }

  const rejection =
    notice === "not-your-turn"
      ? labels.notYourTurnNotice
      : notice === "illegal-action"
        ? labels.actionRejectedNotice
        : "";
  const waitingMessage =
    isHost || view.result === null
      ? null
      : view.matchWinnerId === null
        ? labels.waitingForNextHand
        : labels.waitingForRematch;
  const liveNotice = [rejection, alert, waitingMessage].filter(Boolean).join(" ");
  const statusMessage =
    snapshot.tableStatus?.code === "seat-left"
      ? `${snapshot.tableStatus.seatName}${labels.seatLeftSuffix}`
      : snapshot.statusMessage;

  return {
    kind: "live",
    bar: { roomCode, isHost, notice: liveNotice },
    view,
    legalActions,
    options: {
      isSoloControlsVisible: false,
      canAdvanceHand: isHost,
      canStartNewMatch: false,
      canRematch: isHost && canStartMatch,
      canReturnToLobby: isHost,
      waitingMessage,
      statusMessage,
    },
  };
}
