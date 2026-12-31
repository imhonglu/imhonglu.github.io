/** 게스트의 방 이용이 끝난 원인에 따라 안내 제목을 구분합니다. */
export type EndedRoomReason = "host-disconnected" | "rejected";

/** 경기 중에 표시할 방 정보와 필요할 때 표시할 알림을 정의합니다. */
export interface HoldemRoomLiveBarState {
  readonly roomCode: string;
  readonly isHost: boolean;
  readonly notice?: string;
}
