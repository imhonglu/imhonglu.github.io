import type { LegalActions, PlayerAction, SeatId, SeatKind, SeatTableView } from "./game.ts";

/** Reasons the host can send a notice to a peer. */
export type P2pNoticeCode =
  | "room-full"
  | "match-in-progress"
  | "illegal-action"
  | "not-your-turn"
  | "host-closed";

/** Whether the host has started the match. */
type LobbyStatus = "waiting" | "playing";

/** Public identity of a seat in the lobby. */
export interface LobbySeatInfo {
  readonly id: SeatId;
  readonly name: string;
  readonly kind: SeatKind;
  readonly isHost: boolean;
}

/** Room membership and status published by the host. */
export interface LobbySnapshot {
  readonly roomCode: string;
  readonly hostPeerId: string;
  readonly status: LobbyStatus;
  readonly maxSeats: number;
  readonly seats: readonly LobbySeatInfo[];
}

/** Requests a client can submit to the host. */
export type ClientToHostMessage =
  | { readonly type: "hello"; readonly name: string }
  | {
      readonly type: "action";
      readonly handNumber: number;
      readonly actionSeq: number;
      readonly action: PlayerAction;
    };

/** Lobby updates, per-viewer table state and notices from the host. */
export type HostToClientMessage =
  | { readonly type: "lobby"; readonly lobby: LobbySnapshot }
  | {
      readonly type: "table-state";
      readonly actionSeq: number;
      readonly view: SeatTableView;
      readonly legalActions: LegalActions;
      readonly statusMessage: string | null;
    }
  | { readonly type: "notice"; readonly code: P2pNoticeCode; readonly message: string };

/** A message exchanged over the Hold'em channel. */
export type P2pMessage = ClientToHostMessage | HostToClientMessage;
