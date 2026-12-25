/** 로컬 오류 처리기에 전달할 방 오류나 메시지 전송 실패 정보를 담습니다. */
export interface P2pTransportError {
  readonly code: string;
  readonly message: string;
  readonly peerId?: string;
  /** 전송에 실패한 원문으로, 로컬 오류 구독자에게만 전달합니다. */
  readonly payload?: string;
  readonly turnConfigured?: boolean;
  readonly cause?: unknown;
}

/** 같은 방의 피어들과 직렬화한 홀덤 메시지를 주고받습니다. */
export interface P2pTransport {
  readonly roomCode: string;
  readonly selfPeerId: string;
  /** 지정한 피어 한 명에게만 메시지를 보냅니다. */
  readonly sendTo: (peerId: string, payload: string) => Promise<void>;
  /** 다른 모든 피어에게 메시지를 보냅니다. */
  readonly broadcast: (payload: string) => Promise<void>;
  /** 수신 메시지를 구독하고 구독 해제 함수를 반환합니다. */
  readonly onMessage: (handler: (payload: string, fromPeerId: string) => void) => () => void;
  /** 현재 방에 있는 피어를 차례로 알리고 새 피어의 입장을 구독합니다. */
  readonly onPeerJoin: (handler: (peerId: string) => void) => () => void;
  /** 피어의 퇴장을 구독합니다. */
  readonly onPeerLeave: (handler: (peerId: string) => void) => () => void;
  /** 전송 오류를 구독합니다. */
  readonly onError: (handler: (error: P2pTransportError) => void) => () => void;
  /** 연결 종료와 모든 구독 해제를 한 번만 수행합니다. */
  readonly leave: () => Promise<void>;
}
