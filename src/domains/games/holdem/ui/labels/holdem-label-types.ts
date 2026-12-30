// cspell:words preflop
import type { Street } from "../../constants/holdem-streets.ts";
import type { HoldemSpeed } from "../../constants/pacing.ts";
import type { SoloSeatCount } from "../../constants/solo-seat-counts.ts";
import type { PlayerAction } from "../../types/game.ts";
import type { PreflopShape } from "../../types/hand-hint.ts";
import type { HandCategory } from "../../types/hand-rank.ts";
import type { HoldemTermKey } from "../../types/holdem-term-key.ts";

/** 홀덤 테이블에서 지원하는 언어입니다. */
export type HoldemLocale = "ko" | "en";

/** 용어 사전과 테이블 툴팁에 함께 쓰는 용어 설명입니다. */
interface HoldemTermEntry {
  readonly title: string;
  readonly badge: string;
  readonly summary: string;
}

/** 게임 모드 선택, 방 설정, 멀티플레이 연결 상태를 안내하는 문구입니다. */
export interface HoldemP2pLabels {
  readonly soloMode: string;
  readonly p2pMode: string;
  readonly modeSwitch: string;
  readonly title: string;
  readonly subtitle: string;
  readonly nickname: string;
  readonly nicknamePlaceholder: string;
  readonly createRoom: string;
  readonly joinRoom: string;
  readonly lobbyTitle: string;
  readonly roomCode: string;
  readonly roomCodePlaceholder: string;
  readonly copyInvite: string;
  readonly copied: string;
  readonly inviteUrl: string;
  readonly inviteQrLabel: string;
  readonly inviteQrHint: string;
  readonly roleHost: string;
  readonly roleGuest: string;
  readonly youBadge: string;
  readonly botBadge: string;
  readonly seatsHeading: string;
  /** 퇴장한 참가자의 닉네임 뒤에 붙이는 안내 문구입니다. */
  readonly seatLeftSuffix: string;
  readonly addBot: string;
  readonly removeBot: string;
  readonly startMatch: string;
  readonly needMorePlayers: string;
  readonly waitingForHost: string;
  readonly waitingForNextHand: string;
  readonly endedTitle: string;
  readonly waitingForRematch: string;
  readonly connecting: string;
  readonly searchingHost: string;
  readonly leaveRoom: string;
  readonly close: string;
  readonly disbandConfirmMessage: string;
  readonly disbandLeaveMessage: string;
  readonly disbandConfirmAction: string;
  readonly disbandCancelAction: string;
  readonly returnToLobby: string;
  readonly backToSetup: string;
  readonly backToSolo: string;
  readonly invalidRoomCode: string;
  readonly connectFailed: string;
  readonly peerConnectWarning: string;
  readonly relayWarning: string;
  readonly sendWarning: string;
  readonly actionRejectedNotice: string;
  readonly notYourTurnNotice: string;
  readonly hostDisconnected: string;
  readonly roomFull: string;
  readonly matchInProgress: string;
  readonly trustNotice: string;
}

/** 내 패 힌트와 덱 트래커에 표시하는 문구입니다. */
interface HoldemHintLabels {
  readonly hintToggle: string;
  readonly trackerToggle: string;
  readonly trackerTitle: string;
  readonly trackerEmpty: string;
  readonly outsLabel: string;
  readonly noDraws: string;
  readonly riverLocked: string;
  readonly unseenPrefix: string;
  readonly unseenSuffix: string;
  /** 덱 트래커 하단의 무늬별 남은 카드 영역 제목입니다. */
  readonly remainingSuitsLabel: string;
  readonly preflopShapes: Readonly<Record<PreflopShape, string>>;
}

/** 규칙 가이드에서 용어나 단축키를 설명하는 항목입니다. */
interface HoldemRuleItem {
  readonly term: string;
  readonly summary: string;
}

/** 초보자용 규칙 가이드의 탭과 본문에 쓰는 문구입니다. */
interface HoldemRulesLabels {
  readonly toggle: string;
  readonly title: string;
  readonly close: string;
  readonly tabs: {
    readonly flow: string;
    readonly hands: string;
    readonly actions: string;
    readonly glossary: string;
  };
  readonly glossaryGroups: {
    readonly streets: string;
    readonly shapes: string;
    readonly table: string;
  };
  readonly flowItems: readonly HoldemRuleItem[];
  readonly handDescriptions: Readonly<Record<HandCategory, string>>;
  readonly actionItems: readonly HoldemRuleItem[];
  readonly shortcutItems: readonly HoldemRuleItem[];
}

/** 혼자 하기와 멀티플레이에 공통으로 쓰는 테이블 문구입니다. */
export interface HoldemLabels {
  readonly locale: HoldemLocale;
  readonly hint: HoldemHintLabels;
  readonly p2p: HoldemP2pLabels;
  readonly categories: Readonly<Record<HandCategory, string>>;
  readonly streets: Readonly<Record<Street, string>>;
  readonly streetProgress: string;
  readonly terms: Readonly<Record<HoldemTermKey, HoldemTermEntry>>;
  readonly actions: Readonly<Record<PlayerAction["type"], string>>;
  readonly seats: Readonly<Record<SoloSeatCount, string>>;
  readonly dealer: string;
  readonly smallBlind: string;
  readonly bigBlind: string;
  readonly dealerTitle: string;
  readonly smallBlindTitle: string;
  readonly bigBlindTitle: string;
  readonly addChipsPrefix: string;
  readonly addChipsSuffix: string;
  readonly showAllOuts: string;
  readonly showLessOuts: string;
  readonly rules: HoldemRulesLabels;
  readonly seatCount: string;
  /** 진행 속도 선택 메뉴의 제목입니다. */
  readonly speed: string;
  /** 진행 속도별 표시 이름입니다. */
  readonly speeds: Readonly<Record<HoldemSpeed, string>>;
  /** 소리를 켰을 때 표시하는 문구입니다. */
  readonly soundOn: string;
  /** 소리를 껐을 때 표시하는 문구입니다. */
  readonly soundOff: string;
  readonly newMatch: string;
  readonly nextHand: string;
  readonly playAgain: string;
  readonly rematch: string;
  readonly eliminated: string;
  readonly matchVictory: string;
  readonly wonMatchSuffix: string;
  readonly handsPlayedSuffix: string;
  readonly eliminatedNotice: string;
  readonly spectating: string;
  readonly waitingForActor: string;
  readonly foldedSpectating: string;
  readonly wonByFold: string;
  readonly hand: string;
  readonly blinds: string;
  readonly stack: string;
  readonly pot: string;
  readonly mainPot: string;
  readonly sidePot: string;
  readonly halfPot: string;
  readonly max: string;
  readonly raiseTo: string;
  readonly folded: string;
  readonly sittingOut: string;
  readonly winner: string;
  readonly splitPot: string;
  readonly matchOver: string;
  readonly yourTurn: string;
  /** 히어로 좌석 상단에 표시하는 식별 배지의 문구입니다. */
  readonly youTag: string;
  /** 활성화된 액션 독 상단에 표시하는 안내 문구입니다. */
  readonly yourTurnAction: string;
  /** 족보 강도를 5칸으로 나타내는 핍의 접근성 이름입니다. */
  readonly handStrength: string;
  readonly toAct: string;
  /** 플레이어가 다음 행동을 고민하는 동안 표시하는 문구입니다. */
  readonly thinking: string;
  readonly log: string;
  /** 모바일 접이식 진행 기록 탭에 표시하는 짧은 제목입니다. */
  readonly logShort: string;
  /** 진행 기록 헤더의 건수 뒤에 붙는 단위입니다. */
  readonly logCountSuffix: string;
  readonly emptyLog: string;
  /** 상단 툴바에서 설정 팝오버를 여닫는 버튼의 문구입니다. */
  readonly settings: string;
  /** 설정 팝오버 영역의 접근성 이름입니다. */
  readonly settingsMenu: string;
  /** 설정에서 힌트와 트래커를 묶는 제목입니다. */
  readonly displaySettings: string;
  /** 모바일 설정 팝오버에서 인원 선택과 새 매치를 묶는 제목입니다. */
  readonly matchSettings: string;
  /** 모바일 접이식 트래커·기록 바의 접근성 이름입니다. */
  readonly mobileRailLabel: string;
  readonly shortcuts: string;
}
