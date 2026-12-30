import type { LegalActions, PlayerAction, SeatId, SeatKind, SeatTableView } from "./game.ts";
import type { P2pTableStatus } from "./p2p-table-status.ts";

/** 호스트가 피어에게 알림을 보낼 수 있는 사유를 나타냅니다. */
export type P2pNoticeCode =
  | "room-full"
  | "match-in-progress"
  | "illegal-action"
  | "not-your-turn"
  | "host-closed";

/** 호스트가 경기를 시작했는지 나타냅니다. */
type LobbyStatus = "waiting" | "playing";

/** 로비에서 공개하는 좌석 식별 정보를 나타냅니다. */
export interface LobbySeatInfo {
  readonly id: SeatId;
  readonly name: string;
  readonly kind: SeatKind;
  readonly isHost: boolean;
}

/** 호스트가 공개하는 방의 참가자 목록과 상태를 나타냅니다. */
export interface LobbySnapshot {
  readonly roomCode: string;
  readonly hostPeerId: string;
  readonly status: LobbyStatus;
  readonly maxSeats: number;
  readonly seats: readonly LobbySeatInfo[];
}

/** 클라이언트가 호스트에 보낼 수 있는 요청을 나타냅니다. */
export type ClientToHostMessage =
  | { readonly type: "hello"; readonly name: string }
  | {
      readonly type: "action";
      readonly handNumber: number;
      readonly actionSeq: number;
      readonly action: PlayerAction;
    };

/** 호스트가 보내는 로비 변경 사항, 수신자별 테이블 상태, 알림을 나타냅니다. */
export type HostToClientMessage =
  | { readonly type: "lobby"; readonly lobby: LobbySnapshot }
  | {
      readonly type: "table-state";
      readonly actionSeq: number;
      readonly view: SeatTableView;
      readonly legalActions: LegalActions;
      readonly statusMessage: string | null;
      readonly tableStatus?: P2pTableStatus | null;
    }
  | { readonly type: "notice"; readonly code: P2pNoticeCode; readonly message: string };

/** Hold'em 채널에서 주고받는 메시지를 나타냅니다. */
export type P2pMessage = ClientToHostMessage | HostToClientMessage;
