// cspell:words holdem
import type { HandResult, PlayerAction, SeatId } from "./game.ts";

/** 이벤트를 보고한 세션이나 구성 요소를 식별합니다. */
type HoldemEventScope = "solo" | "host" | "guest" | "transport" | "ui";

interface EventContext {
  readonly timestamp: number;
  readonly scope: HoldemEventScope;
}

interface HandContext {
  readonly roomCode?: string;
  readonly handNumber: number;
}

interface PeerContext {
  readonly roomCode: string;
  readonly peerId: string;
}

/**
 * 세션과 전송 계층, UI가 공유하는 공개 진단 정보입니다.
 *
 * @remarks
 * 비공개 카드는 절대 포함하지 않습니다.
 */
export type HoldemEvent = EventContext &
  (
    | (HandContext & {
        readonly type: "match-started";
        readonly seatCount: number;
      })
    | (HandContext & {
        readonly type: "action-submitted";
        readonly seatId: SeatId;
        readonly actionType: PlayerAction["type"];
      })
    | (HandContext & {
        readonly type: "action-applied";
        readonly seatId: SeatId;
        readonly actionType: PlayerAction["type"];
      })
    | (HandContext & {
        readonly type: "action-rejected";
        readonly seatId: SeatId;
        readonly code: string;
        readonly reason: string;
      })
    | (HandContext & {
        readonly type: "bot-acted";
        readonly seatId: SeatId;
        readonly actionType: PlayerAction["type"];
      })
    | (HandContext & {
        readonly type: "hand-settled";
        readonly reason: HandResult["reason"];
        readonly potAwarded: number;
        readonly winners: readonly SeatId[];
      })
    | (PeerContext & { readonly type: "peer-joined" })
    | (PeerContext & { readonly type: "peer-left" })
    | (PeerContext & {
        readonly type: "peer-rejected";
        readonly code: string;
        readonly reason: string;
      })
    | {
        readonly type: "seat-forfeited";
        readonly roomCode: string;
        readonly seatId: SeatId;
        readonly handNumber: number;
      }
    | (PeerContext & {
        readonly type: "message-dropped";
        readonly reason: string;
      })
    | {
        readonly type: "host-discovered";
        readonly roomCode: string;
        readonly hostPeerId: string;
      }
    | {
        readonly type: "host-disconnected";
        readonly roomCode: string;
        readonly hostPeerId: string;
        readonly reason: string;
      }
    | {
        readonly type: "transport-connected";
        readonly roomCode: string;
        readonly selfPeerId: string;
      }
    | {
        readonly type: "transport-error";
        readonly roomCode?: string;
        readonly peerId?: string;
        readonly code: string;
        readonly message: string;
      }
    | {
        readonly type: "ui-notice";
        readonly roomCode?: string;
        readonly code: string;
        readonly message: string;
      }
    | {
        readonly type: "session-closed";
        readonly roomCode?: string;
      }
  );

/** 공개 이벤트가 발생할 때마다 해당 이벤트를 하나씩 받습니다. */
export type HoldemObserver = (event: HoldemEvent) => void;
