// cspell:words preflop
import type { HoldemSpeed } from "../constants/pacing.ts";
import type { PlayerAction, Street } from "../types/game.ts";
import type { PreflopShape } from "../types/hand-hint.ts";
import type { HandCategory } from "../types/hand-rank.ts";

/** Languages supported by the table. */
type HoldemLocale = "ko" | "en";

/** Mode controls, room setup and multiplayer session messages. */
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
  readonly roomCode: string;
  readonly roomCodePlaceholder: string;
  readonly copyInvite: string;
  readonly copied: string;
  readonly inviteUrl: string;
  readonly roleHost: string;
  readonly roleGuest: string;
  readonly youBadge: string;
  readonly botBadge: string;
  readonly seatsHeading: string;
  readonly addBot: string;
  readonly removeBot: string;
  readonly startMatch: string;
  readonly needMorePlayers: string;
  readonly waitingForHost: string;
  readonly waitingForNextHand: string;
  readonly waitingForRematch: string;
  readonly connecting: string;
  readonly searchingHost: string;
  readonly leaveRoom: string;
  readonly returnToLobby: string;
  readonly backToSetup: string;
  readonly backToSolo: string;
  readonly invalidRoomCode: string;
  readonly connectFailed: string;
  readonly diagnosticsTitle: string;
  readonly diagnosticsEmpty: string;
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

/** Hand hints and deck tracker copy for the viewer. */
interface HoldemHintLabels {
  readonly hintToggle: string;
  readonly trackerToggle: string;
  readonly trackerTitle: string;
  readonly trackerEmpty: string;
  readonly currentHand: string;
  readonly outsLabel: string;
  readonly totalOuts: string;
  readonly noDraws: string;
  readonly riverLocked: string;
  readonly unseenPrefix: string;
  readonly unseenSuffix: string;
  readonly preflopShapes: Readonly<Record<PreflopShape, string>>;
}

/** A guide entry explaining a term or shortcut. */
interface HoldemRuleItem {
  readonly term: string;
  readonly summary: string;
}

/** Beginner guide navigation and content. */
interface HoldemRulesLabels {
  readonly toggle: string;
  readonly title: string;
  readonly close: string;
  readonly tabs: {
    readonly flow: string;
    readonly hands: string;
    readonly actions: string;
  };
  readonly flowItems: readonly HoldemRuleItem[];
  readonly handDescriptions: Readonly<Record<HandCategory, string>>;
  readonly actionItems: readonly HoldemRuleItem[];
  readonly shortcutItems: readonly HoldemRuleItem[];
}

/** Table copy shared by local and multiplayer games. */
export interface HoldemLabels {
  readonly locale: HoldemLocale;
  readonly hint: HoldemHintLabels;
  readonly p2p: HoldemP2pLabels;
  readonly categories: Readonly<Record<HandCategory, string>>;
  readonly streets: Readonly<Record<Street, string>>;
  readonly actions: Readonly<Record<PlayerAction["type"], string>>;
  readonly seats: Readonly<Record<2 | 4 | 6, string>>;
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
  /** Table speed selector. */
  readonly speed: string;
  /** Display names for the available pacing profiles. */
  readonly speeds: Readonly<Record<HoldemSpeed, string>>;
  /** Table sound control. */
  readonly sound: string;
  /** Status when sound is enabled. */
  readonly soundOn: string;
  /** Status when sound is muted. */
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
  readonly toAct: string;
  /** Status while a player considers an action. */
  readonly thinking: string;
  readonly log: string;
  readonly emptyLog: string;
  readonly shortcuts: string;
}

const controls = {
  seats: { 2: "2P", 4: "4P", 6: "6P" },
  dealer: "D",
  smallBlind: "SB",
  bigBlind: "BB",
  addChipsPrefix: "+",
  halfPot: "1/2",
  max: "Max",
};

const labels = {
  en: {
    ...controls,
    locale: "en",
    dealerTitle: "Dealer button",
    smallBlindTitle: "Small blind (forced half bet)",
    bigBlindTitle: "Big blind (forced opening bet)",
    addChipsSuffix: " more",
    showAllOuts: "Show all outs",
    showLessOuts: "Show fewer outs",
    rules: {
      toggle: "Rules",
      title: "Texas Hold'em Guide",
      close: "Close",
      tabs: { flow: "How to Play", hands: "Hand Rankings", actions: "Actions / Keys" },
      flowItems: [
        {
          term: "Goal",
          summary:
            "Make the strongest 5-card poker hand from your 2 hole cards and 5 shared board cards.",
        },
        {
          term: "4 Streets",
          summary:
            "Preflop (2 hole cards) -> Flop (3 board) -> Turn (4th) -> River (5th) -> Showdown.",
        },
        {
          term: "D / SB / BB",
          summary:
            "Play moves clockwise from the Dealer (D). Small Blind (SB) and Big Blind (BB) post forced opening bets.",
        },
        {
          term: "Hint (H) / Tracker (T)",
          summary:
            "Turn on Hint to highlight your made hand cards directly, and Deck Tracker to see draw outs and odds.",
        },
      ],
      handDescriptions: {
        "royal-flush": "A, K, Q, J, 10 of the same suit (unbeatable).",
        "straight-flush": "Five consecutive cards of the same suit.",
        "four-of-a-kind": "Four cards of the same rank.",
        "full-house": "Three of a kind plus a pair.",
        flush: "Any five cards of the same suit.",
        straight: "Five consecutive ranks of mixed suits (A can be low in A-2-3-4-5).",
        "three-of-a-kind": "Three cards of the same rank.",
        "two-pair": "Two different pairs.",
        "one-pair": "Two cards of the same rank.",
        "high-card": "No combination; the highest card plays.",
      },
      actionItems: [
        { term: "Fold", summary: "Give up your hand and forfeit chips already in the pot." },
        {
          term: "Check",
          summary: "Pass the turn with 0 chips when nobody has bet on this street.",
        },
        { term: "Call", summary: "Match the current bet to stay in the hand." },
        {
          term: "Bet / Raise",
          summary:
            "Put chips in or raise the total street bet (the slider shows your total bet for this street).",
        },
        {
          term: "All-in",
          summary: "Commit all remaining chips. You stay eligible for the pot up to your stake.",
        },
        {
          term: "Side Pot",
          summary:
            "Created when a short-stacked player goes all-in and others keep betting extra chips.",
        },
      ],
      shortcutItems: [
        { term: "F", summary: "Fold" },
        { term: "C", summary: "Check or call" },
        { term: "R", summary: "Bet or raise" },
        { term: "N / Enter", summary: "Next hand or rematch" },
        { term: "H", summary: "Toggle card hint" },
        { term: "T", summary: "Toggle deck tracker" },
        { term: "M", summary: "Mute or unmute sound" },
        { term: "?", summary: "Open or close rules guide" },
        { term: "Esc", summary: "Close guide" },
      ],
    },
    hint: {
      hintToggle: "Hint",
      trackerToggle: "Tracker",
      trackerTitle: "Deck Tracker",
      trackerEmpty: "No active hand.",
      currentHand: "Current",
      outsLabel: "outs",
      totalOuts: "Total outs",
      noDraws: "No higher draws",
      riverLocked: "River complete",
      unseenPrefix: "",
      unseenSuffix: " unseen",
      preflopShapes: {
        "pocket-pair": "Pocket Pair",
        "suited-connector": "Suited Connector",
        suited: "Suited",
        connector: "Connector",
        "high-card": "High Cards",
      },
    },
    p2p: {
      soloMode: "Solo",
      p2pMode: "P2P Room",
      modeSwitch: "Game mode",
      title: "Serverless P2P Room",
      subtitle: "Play 2-6 player Hold'em over WebRTC without a backend server.",
      nickname: "Nickname",
      nicknamePlaceholder: "Player",
      createRoom: "Create Room",
      joinRoom: "Join Room",
      roomCode: "Room Code",
      roomCodePlaceholder: "PLAY23",
      copyInvite: "Copy Link",
      copied: "Copied",
      inviteUrl: "Invite Link",
      roleHost: "Host",
      roleGuest: "Guest",
      youBadge: "You",
      botBadge: "Bot",
      seatsHeading: "Seated Players",
      addBot: "+ Bot",
      removeBot: "- Bot",
      startMatch: "Start Match",
      needMorePlayers: "At least 2 players are needed to start.",
      waitingForHost: "Waiting for host to start the match...",
      waitingForNextHand: "Waiting for host to deal next hand...",
      waitingForRematch: "Waiting for host to start a rematch or return to lobby...",
      connecting: "Connecting to room...",
      searchingHost: "Connected to room. Waiting for host...",
      leaveRoom: "Leave Room",
      returnToLobby: "Lobby",
      backToSetup: "Back to Room Setup",
      backToSolo: "Switch to Solo",
      invalidRoomCode: "Enter a 4-16 character room code (A-Z, 0-9).",
      connectFailed: "Could not connect to the room. Please try again.",
      diagnosticsTitle: "Connection diagnostics",
      diagnosticsEmpty: "No room events yet.",
      peerConnectWarning:
        "WebRTC peer connection failed. Strict NAT or firewall rules may be blocking direct traffic.",
      relayWarning: "A signaling relay failed to respond. Retrying on remaining relays.",
      sendWarning: "Failed to deliver an update to a peer.",
      actionRejectedNotice: "Host rejected that action.",
      notYourTurnNotice: "Wait for your turn before acting.",
      hostDisconnected: "Host disconnected. The match has ended.",
      roomFull: "This room is already full (max 6 players).",
      matchInProgress: "A match is already in progress in this room.",
      trustNotice:
        "Friendly P2P table: the host deals cards locally (not for real-money play). Strict corporate/mobile NAT firewalls may block WebRTC.",
    },
    categories: {
      "high-card": "High Card",
      "one-pair": "One Pair",
      "two-pair": "Two Pair",
      "three-of-a-kind": "Three of a Kind",
      straight: "Straight",
      flush: "Flush",
      "full-house": "Full House",
      "four-of-a-kind": "Four of a Kind",
      "straight-flush": "Straight Flush",
      "royal-flush": "Royal Flush",
    },
    streets: {
      preflop: "Preflop",
      flop: "Flop",
      turn: "Turn",
      river: "River",
      showdown: "Showdown",
    },
    actions: {
      fold: "Fold",
      check: "Check",
      call: "Call",
      bet: "Bet",
      raise: "Raise",
      "all-in": "All-in",
    },
    seatCount: "Players",
    speed: "Speed",
    speeds: { slow: "Slow", normal: "Normal", fast: "Fast" },
    sound: "Sound",
    soundOn: "Sound on",
    soundOff: "Muted",
    newMatch: "New Match",
    nextHand: "Next Hand",
    playAgain: "Play Again",
    rematch: "Rematch",
    eliminated: "Eliminated",
    matchVictory: "You won the match!",
    wonMatchSuffix: " wins",
    handsPlayedSuffix: " hands",
    eliminatedNotice: "You are out of chips.",
    spectating: "Spectating",
    waitingForActor: "Waiting for",
    foldedSpectating: "Folded this hand - watching the rest of the hand.",
    wonByFold: "Won uncontested",
    hand: "Hand",
    blinds: "Blinds",
    stack: "Stack",
    pot: "Pot",
    mainPot: "Main pot",
    sidePot: "Side pot",
    raiseTo: "Raise to",
    folded: "Folded",
    sittingOut: "Out",
    winner: "Winner",
    splitPot: "Split pot",
    matchOver: "Match over",
    yourTurn: "Your turn",
    toAct: "To act",
    thinking: "Thinking",
    log: "Action log",
    emptyLog: "No actions yet.",
    shortcuts:
      "F Fold / C Check or call / R Bet or raise / N or Enter Next / H Hint / T Tracker / ? Rules / M Mute",
  },
  ko: {
    ...controls,
    locale: "ko",
    dealerTitle: "딜러 버튼 (기준 자리)",
    smallBlindTitle: "스몰 블라인드 (의무 소액 베팅)",
    bigBlindTitle: "빅 블라인드 (의무 기본 베팅)",
    addChipsSuffix: " 추가",
    showAllOuts: "전체 아웃 보기",
    showLessOuts: "접기",
    rules: {
      toggle: "규칙",
      title: "텍사스 홀덤 가이드",
      close: "닫기",
      tabs: { flow: "진행 방법", hands: "족보 서열", actions: "액션 / 단축키" },
      flowItems: [
        {
          term: "목표",
          summary: "내 카드 2장과 공유 보드 5장(총 7장) 중 가장 강한 5장 조합으로 팟을 차지합니다.",
        },
        {
          term: "4단계 진행",
          summary:
            "프리플롭(2장) -> 플롭(보드 3장) -> 턴(4번째) -> 리버(5번째) -> 쇼다운 순으로 진행합니다.",
        },
        {
          term: "D / SB / BB",
          summary:
            "딜러(D) 기준 시계 방향으로 진행하며, SB와 BB가 매 핸드 기본 팟을 의무 베팅합니다.",
        },
        {
          term: "힌트(H) / 트래커(T)",
          summary:
            "힌트는 완성된 메이드 카드를 직접 강조하고, 트래커는 개선 아웃과 확률을 실시간으로 보여줍니다.",
        },
      ],
      handDescriptions: {
        "royal-flush": "같은 무늬의 A, K, Q, J, 10 (최강 족보).",
        "straight-flush": "같은 무늬로 연속된 숫자 5장.",
        "four-of-a-kind": "같은 숫자 4장.",
        "full-house": "트리플(같은 숫자 3장) + 원 페어(같은 숫자 2장).",
        flush: "숫자와 무관하게 같은 무늬 5장.",
        straight: "무늬와 무관하게 연속된 숫자 5장 (A-2-3-4-5 포함).",
        "three-of-a-kind": "같은 숫자 3장.",
        "two-pair": "서로 다른 원 페어 2쌍.",
        "one-pair": "같은 숫자 2장.",
        "high-card": "족보가 없으면 가장 높은 카드로 승부합니다.",
      },
      actionItems: [
        { term: "폴드", summary: "이번 핸드를 포기하고 팟 경쟁에서 빠집니다." },
        { term: "체크", summary: "앞선 베팅이 없을 때 추가 칩 없이 차례를 넘깁니다." },
        { term: "콜", summary: "현재 최고 베팅액에 맞춰 칩을 내고 핸드를 이어갑니다." },
        {
          term: "베팅 / 레이즈",
          summary: "새 베팅을 걸거나 판돈을 올립니다 (슬라이더 금액은 이번 라운드 총 베팅액 기준).",
        },
        {
          term: "올인",
          summary: "보유한 칩을 전부 겁니다. 본인 칩 범위의 팟까지 승부할 수 있습니다.",
        },
        {
          term: "사이드 팟",
          summary:
            "칩이 적은 플레이어가 올인한 뒤 남은 플레이어끼리 추가 베팅할 때 분리되는 팟입니다.",
        },
      ],
      shortcutItems: [
        { term: "F", summary: "폴드" },
        { term: "C", summary: "체크 또는 콜" },
        { term: "R", summary: "베팅 또는 레이즈" },
        { term: "N / Enter", summary: "다음 핸드 또는 다시 하기" },
        { term: "H", summary: "족보 카드 힌트 전환" },
        { term: "T", summary: "덱트래커 표시 전환" },
        { term: "M", summary: "소리 켬/음소거" },
        { term: "?", summary: "규칙 가이드 열기/닫기" },
        { term: "Esc", summary: "가이드 닫기" },
      ],
    },
    hint: {
      hintToggle: "힌트",
      trackerToggle: "트래커",
      trackerTitle: "덱트래커",
      trackerEmpty: "진행 중인 핸드가 없습니다.",
      currentHand: "현재 패",
      outsLabel: "아웃",
      totalOuts: "총 아웃",
      noDraws: "추가 개선 아웃 없음",
      riverLocked: "리버 확정",
      unseenPrefix: "미공개 ",
      unseenSuffix: "장",
      preflopShapes: {
        "pocket-pair": "포켓 페어",
        "suited-connector": "수티드 커넥터",
        suited: "수티드",
        connector: "커넥터",
        "high-card": "하이 카드",
      },
    },
    p2p: {
      soloMode: "솔로",
      p2pMode: "P2P 방",
      modeSwitch: "게임 모드",
      title: "서버리스 P2P 방",
      subtitle: "별도 서버 없이 WebRTC로 2~6인 홀덤을 플레이합니다.",
      nickname: "닉네임",
      nicknamePlaceholder: "플레이어",
      createRoom: "방 만들기",
      joinRoom: "방 참가",
      roomCode: "방 코드",
      roomCodePlaceholder: "PLAY23",
      copyInvite: "링크 복사",
      copied: "복사됨",
      inviteUrl: "초대 링크",
      roleHost: "호스트",
      roleGuest: "게스트",
      youBadge: "나",
      botBadge: "봇",
      seatsHeading: "참가자",
      addBot: "+ 봇 추가",
      removeBot: "- 봇 제거",
      startMatch: "매치 시작",
      needMorePlayers: "시작하려면 최소 2명이 필요합니다.",
      waitingForHost: "호스트가 매치를 시작할 때까지 기다리는 중...",
      waitingForNextHand: "호스트가 다음 핸드를 시작할 때까지 기다리는 중...",
      waitingForRematch: "호스트가 재경기 또는 로비 복귀를 준비 중입니다...",
      connecting: "방에 연결하는 중...",
      searchingHost: "방에 연결했습니다. 호스트를 찾는 중...",
      leaveRoom: "방 나가기",
      returnToLobby: "로비로",
      backToSetup: "방 설정으로",
      backToSolo: "솔로로 전환",
      invalidRoomCode: "4~16자의 영문이나 숫자로 방 코드를 입력하세요.",
      connectFailed: "방에 연결하지 못했습니다. 다시 시도해 주세요.",
      diagnosticsTitle: "연결 진단",
      diagnosticsEmpty: "아직 기록된 방 이벤트가 없습니다.",
      peerConnectWarning:
        "WebRTC 피어 연결에 실패했습니다. 사내나 모바일 NAT 방화벽이 직접 연결을 막을 수 있습니다.",
      relayWarning: "일부 시그널링 릴레이가 응답하지 않았습니다. 남은 릴레이로 연결을 이어갑니다.",
      sendWarning: "상대 피어에 상태를 전송하지 못했습니다.",
      actionRejectedNotice: "호스트가 요청한 액션을 거부했습니다.",
      notYourTurnNotice: "내 차례가 될 때까지 기다려 주세요.",
      hostDisconnected: "호스트 연결이 끊어져 매치가 끝났습니다.",
      roomFull: "방 정원(최대 6명)이 가득 찼습니다.",
      matchInProgress: "이미 시작된 매치에는 참가할 수 없습니다.",
      trustNotice:
        "친선용 P2P 테이블로 현금 베팅에는 적합하지 않습니다. 카드는 호스트 브라우저에서 배분하며, 사내나 모바일 환경의 엄격한 NAT 방화벽에서는 WebRTC 연결이 제한될 수 있습니다.",
    },
    categories: {
      "high-card": "하이 카드",
      "one-pair": "원 페어",
      "two-pair": "투 페어",
      "three-of-a-kind": "트리플",
      straight: "스트레이트",
      flush: "플러시",
      "full-house": "풀 하우스",
      "four-of-a-kind": "포카드",
      "straight-flush": "스트레이트 플러시",
      "royal-flush": "로열 플러시",
    },
    streets: {
      preflop: "프리플롭",
      flop: "플롭",
      turn: "턴",
      river: "리버",
      showdown: "쇼다운",
    },
    actions: {
      fold: "폴드",
      check: "체크",
      call: "콜",
      bet: "베팅",
      raise: "레이즈",
      "all-in": "올인",
    },
    seatCount: "참가 인원",
    speed: "속도",
    speeds: { slow: "느림", normal: "보통", fast: "빠름" },
    sound: "소리",
    soundOn: "소리 켬",
    soundOff: "음소거",
    newMatch: "새 매치",
    nextHand: "다음 핸드",
    playAgain: "다시 하기",
    rematch: "재경기",
    eliminated: "탈락",
    matchVictory: "매치 우승!",
    wonMatchSuffix: " 우승",
    handsPlayedSuffix: "핸드",
    eliminatedNotice: "칩을 모두 소진해 탈락했습니다.",
    spectating: "관전 중",
    waitingForActor: "차례 대기",
    foldedSpectating: "이번 핸드에서 폴드했습니다 - 진행을 지켜보는 중입니다.",
    wonByFold: "상대 폴드 승",
    hand: "핸드",
    blinds: "블라인드",
    stack: "스택",
    pot: "팟",
    mainPot: "메인 팟",
    sidePot: "사이드 팟",
    raiseTo: "레이즈",
    folded: "폴드",
    sittingOut: "자리 비움",
    winner: "승리",
    splitPot: "스플릿 팟",
    matchOver: "매치 종료",
    yourTurn: "내 차례",
    toAct: "차례",
    thinking: "고민 중",
    log: "액션 기록",
    emptyLog: "아직 액션이 없습니다.",
    shortcuts:
      "F 폴드 / C 체크 또는 콜 / R 베팅 또는 레이즈 / N 또는 Enter 다음 / H 힌트 / T 트래커 / ? 규칙 / M 음소거",
  },
} satisfies Record<HoldemLocale, HoldemLabels>;

/** Returns English copy for missing or unsupported locales. */
export function getHoldemLabels(locale?: string): HoldemLabels {
  return locale === "ko" ? labels.ko : labels.en;
}
