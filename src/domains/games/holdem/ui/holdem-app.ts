import type { HoldemSoundPlayer } from "../audio/holdem-sound-engine.ts";
import {
  DEFAULT_HOLDEM_SPEED,
  HOLDEM_STORAGE_KEYS,
  type HoldemSpeed,
} from "../constants/pacing.ts";
import { ROOM_QUERY_PARAM } from "../constants/room-query-param.ts";
import type { SoloSeatCount } from "../constants/solo-seat-counts.ts";
import { HoldemDiagnostics } from "../engine/holdem-diagnostics.ts";
import { isHoldemSpeed } from "../engine/is-holdem-speed.ts";
import { SoloMatchSession, type SoloSessionSnapshot } from "../engine/solo-match-session.ts";
import { parseRoomCodeFromSearch } from "../net/parse-room-code-from-search.ts";
import type { HoldemObserver } from "../types/observability.ts";
import { getHoldemLabels } from "./get-holdem-labels.ts";
import type { HoldemP2pControllerOptions } from "./holdem-p2p-controller.ts";
import { HoldemP2pController } from "./holdem-p2p-controller.ts";
import { HoldemTableUi, type HoldemTableUiCallbacks } from "./holdem-table-ui.ts";

/** 테이블 설정과 공통 이벤트 보고 방식, 멀티플레이 서비스를 지정합니다. */
export interface HoldemAppOptions extends Pick<
  HoldemP2pControllerOptions,
  "getLocationUrl" | "connectTransport" | "copyText" | "generateCode" | "generateNickname"
> {
  /** @defaultValue `"en"` */
  readonly locale?: string;
  /**
   * 페이지를 새로 고치지 않고 언어 변경 알림을 구독합니다.
   *
   * @remarks
   * `mountHoldem`은 테이블을 정리할 때 이 구독 함수가 반환한 해제 함수를 호출합니다.
   */
  readonly subscribeLocale?: (onChange: (locale: string) => void) => () => void;
  /** @defaultValue `2` */
  readonly initialSeatCount?: SoloSeatCount;
  /** 저장한 속도보다 이 값을 우선합니다. 기본 속도는 보통입니다. */
  readonly initialSpeed?: HoldemSpeed;
  /** 저장한 음소거 설정보다 이 값을 우선합니다. 기본적으로 소리를 켭니다. */
  readonly isInitiallyMuted?: boolean;
  /** 저장한 힌트 설정보다 이 값을 우선합니다. 기본적으로 힌트를 켭니다. */
  readonly isHintInitiallyEnabled?: boolean;
  /** 저장한 덱 트래커 표시 설정보다 이 값을 우선합니다. 기본적으로 덱 트래커를 표시합니다. */
  readonly isTrackerInitiallyVisible?: boolean;
  /** 호출자가 수명을 관리하는 사운드 플레이어를 선택적으로 지정합니다. */
  readonly sound?: HoldemSoundPlayer;
  /** 게임 속도와 관계없이 봇의 대기 시간을 밀리초 단위로 고정합니다. */
  readonly botDelayMs?: number;
  /** @defaultValue `Math.random` */
  readonly rng?: () => number;
  /** @defaultValue `Date.now` */
  readonly now?: () => number;
  /** @defaultValue 이 테이블 전용 진단 인스턴스를 새로 생성합니다. */
  readonly diagnostics?: Pick<HoldemDiagnostics, "record">;
  /** 각 이벤트를 진단 기록에 남긴 뒤 호출합니다. */
  readonly onEvent?: HoldemObserver;
  /**
   * 초대 링크로 방 설정 화면을 열 때 사용하는 쿼리 문자열입니다.
   *
   * @defaultValue `window.location.search`
   */
  readonly locationSearch?: string;
}

/** 브라우저 주소에 초기 초대 코드가 남아 있을 때만 해당 쿼리를 지웁니다. */
function clearRoomQueryParam(expectedRoomCode: string) {
  const { pathname, search, hash } = window.location;

  if (parseRoomCodeFromSearch(search) !== expectedRoomCode) {
    return;
  }

  // 다른 쿼리의 인코딩과 값 없는 키를 보존하기 위해 키만 디코딩합니다.
  const pairs = search
    .slice(1)
    .split("&")
    .filter((pair) => {
      const [rawKey] = pair.split("=", 1);

      try {
        return decodeURIComponent(rawKey.replace(/\+/g, " ")) !== ROOM_QUERY_PARAM;
      } catch {
        return true;
      }
    });
  const nextSearch = pairs.length > 0 ? `?${pairs.join("&")}` : "";
  const nextUrl = `${pathname}${nextSearch}${hash}`;

  try {
    window.history.replaceState(window.history.state, "", nextUrl);
  } catch {
    // 브라우저가 주소 변경을 거부해도 솔로 복귀와 세션 정리를 계속합니다.
  }
}

/** 저장한 설정이 없거나 저장소에 접근할 수 없으면 `null`을 반환합니다. */
function readPreference(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** 화면 보조 기능의 저장값이 `"0"`이나 `"false"`일 때만 `false`를 반환합니다. */
function readEnabledPreference(key: string) {
  const value = readPreference(key);

  return value !== "0" && value !== "false";
}

/** 다음에 테이블을 열 때 사용할 설정을 로컬 저장소에 기록합니다. */
function savePreference(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 저장소를 사용할 수 없어도 현재 테이블에는 선택한 설정을 적용합니다.
  }
}

/** 솔로와 P2P 모드가 공유하는 테이블의 설정, 세션 전환과 자원 수명을 관리합니다. */
export class HoldemApp {
  readonly #diagnostics: Pick<HoldemDiagnostics, "record">;
  readonly #onEvent: HoldemObserver | undefined;
  #pendingBrowserInviteCode: string | null;
  readonly #ui: HoldemTableUi | undefined;
  readonly #solo: SoloMatchSession | undefined;
  readonly #p2p: HoldemP2pController | undefined;
  readonly #unsubscribeLocale: (() => void) | undefined;
  #isDisposed = false;
  #isPausedBeforeUpdate = false;
  #hasPendingNewMatch = false;

  /**
   * 설정을 복원하고 테이블을 마운트한 뒤 두 모드와 언어 변경 구독을 연결합니다.
   *
   * @throws 초기화에 실패하면 확보한 자원을 정리한 뒤 원래 오류를 동기적으로 던집니다.
   * @throws `AggregateError` 정리도 실패하면 초기화 오류와 정리 오류를 발생 순서대로 담아 던집니다.
   */
  constructor(container: HTMLElement, options: HoldemAppOptions = {}) {
    const { locale, initialSeatCount, botDelayMs, rng, now, onEvent, locationSearch } = options;
    const speed = options.initialSpeed ?? readPreference(HOLDEM_STORAGE_KEYS.speed);
    const initialSpeed = isHoldemSpeed(speed) ? speed : DEFAULT_HOLDEM_SPEED;
    const mutePreference = options.isInitiallyMuted ?? readPreference(HOLDEM_STORAGE_KEYS.muted);
    const isInitiallyMuted =
      mutePreference === true || mutePreference === "1" || mutePreference === "true";
    this.#diagnostics = options.diagnostics ?? new HoldemDiagnostics();
    this.#onEvent = onEvent;
    const initialRoomCode = parseRoomCodeFromSearch(locationSearch ?? window.location.search);
    this.#pendingBrowserInviteCode = locationSearch === undefined ? initialRoomCode : null;

    try {
      this.#ui = new HoldemTableUi(container, {
        locale,
        initialSeatCount,
        initialSpeed,
        isInitiallyMuted,
        isHintInitiallyEnabled:
          options.isHintInitiallyEnabled ?? readEnabledPreference(HOLDEM_STORAGE_KEYS.hint),
        isTrackerInitiallyVisible:
          options.isTrackerInitiallyVisible ?? readEnabledPreference(HOLDEM_STORAGE_KEYS.tracker),
        sound: options.sound,
        callbacks: this.#createTableCallbacks(),
      });

      this.#solo = new SoloMatchSession({
        initialSeatCount,
        initialSpeed,
        botDelayMs,
        rng,
        now,
        onEvent: (event) => {
          this.#diagnostics.record(event);
          onEvent?.(event);
        },
        onUpdate: (snapshot) => this.#renderSolo(snapshot),
      });

      this.#p2p = new HoldemP2pController({
        ui: this.#ui,
        labels: getHoldemLabels(locale),
        initialRoomCode,
        speed: initialSpeed,
        onModeChange: (mode) => {
          this.#solo?.setPaused(mode === "p2p");

          if (mode === "solo" && this.#pendingBrowserInviteCode !== null) {
            clearRoomQueryParam(this.#pendingBrowserInviteCode);
            this.#pendingBrowserInviteCode = null;
          }
        },
        diagnostics: this.#diagnostics,
        onEvent: this.#onEvent,
        now,
        botDelayMs,
        rng,
        getLocationUrl: options.getLocationUrl,
        connectTransport: options.connectTransport,
        copyText: options.copyText,
        generateCode: options.generateCode,
        generateNickname: options.generateNickname,
      });

      this.#unsubscribeLocale = options.subscribeLocale?.((nextLocale) => {
        if (!this.#isDisposed && this.#p2p?.setLocale(nextLocale) !== true) {
          this.#ui?.setLocale(nextLocale);
        }
      });
    } catch (error) {
      this.#disposeResources(error);
    }
  }

  /**
   * 언어 구독과 두 모드, 테이블을 한 번만 정리합니다. P2P 연결 종료는 기다리지 않습니다.
   *
   * @throws 정리 중 오류가 하나만 발생하면 원래 오류를 동기적으로 던집니다.
   * @throws `AggregateError` 정리 오류가 여러 건이면 발생 순서대로 담아 동기적으로 던집니다.
   */
  dispose(): void {
    if (!this.#isDisposed) {
      this.#disposeResources();
    }
  }

  /** 초기화 오류를 맨 앞에 두고 자원을 역순으로 해제하면서 발생한 오류를 뒤에 추가합니다. */
  #disposeResources(...errors: unknown[]) {
    this.#isDisposed = true;

    for (const dispose of [
      this.#unsubscribeLocale,
      () => this.#p2p?.dispose(),
      () => this.#solo?.dispose(),
      () => this.#ui?.dispose(),
    ]) {
      try {
        dispose?.();
      } catch (error) {
        errors.push(error);
      }
    }

    if (errors.length === 1) {
      throw errors[0];
    }

    if (errors.length > 1) {
      throw new AggregateError(errors, "Failed to dispose Hold'em resources.");
    }
  }

  /** 테이블 조작을 현재 모드에 전달하고 변경한 설정을 저장합니다. */
  #createTableCallbacks(): HoldemTableUiCallbacks {
    return {
      onAction: (action) => this.#activeSession()?.submitAction(action),
      onNextHand: () => this.#activeSession()?.nextHand(),
      onNewMatch: () => this.#newSoloMatch(),
      onRematch: () => {
        if (this.#p2p?.getMode() === "p2p") {
          this.#p2p.rematch();
        } else {
          this.#newSoloMatch();
        }
      },
      onReturnToLobby: () => {
        if (this.#p2p?.getMode() === "p2p") {
          this.#p2p.returnToLobby();
        }
      },
      onSeatCountChange: (count) => this.#newSoloMatch(count),
      onSpeedChange: (speed) => {
        this.#solo?.setSpeed(speed);
        this.#p2p?.setSpeed(speed);
        savePreference(HOLDEM_STORAGE_KEYS.speed, speed);
      },
      onMuteChange: (isMuted) => savePreference(HOLDEM_STORAGE_KEYS.muted, isMuted ? "1" : "0"),
      onHintChange: (isHintEnabled) =>
        savePreference(HOLDEM_STORAGE_KEYS.hint, isHintEnabled ? "1" : "0"),
      onTrackerChange: (isTrackerVisible) =>
        savePreference(HOLDEM_STORAGE_KEYS.tracker, isTrackerVisible ? "1" : "0"),
    };
  }

  #activeSession() {
    return this.#p2p?.getMode() === "p2p" ? this.#p2p : this.#solo;
  }

  /** 솔로 모드에서만 새 매치를 시작하고 첫 화면 갱신을 새 핸드로 처리합니다. */
  #newSoloMatch(count?: SoloSeatCount) {
    if (this.#p2p?.getMode() !== "solo") {
      return;
    }

    this.#hasPendingNewMatch = true;

    try {
      this.#solo?.newMatch(count);
    } finally {
      // onUpdate 전에 새 매치 시작이 실패해도 다음 갱신을 새 핸드로 오인하지 않도록 합니다.
      this.#hasPendingNewMatch = false;
    }
  }

  /** 일시 정지 중에는 모드가 바뀐 첫 갱신만 반영해 P2P 화면을 유지합니다. */
  #renderSolo({ view, legalActions, isPaused }: SoloSessionSnapshot) {
    const isNewHandForced = this.#hasPendingNewMatch;
    this.#hasPendingNewMatch = false;

    if (isPaused && this.#isPausedBeforeUpdate) {
      return;
    }

    const hasModeChanged = isPaused !== this.#isPausedBeforeUpdate;
    this.#isPausedBeforeUpdate = isPaused;
    this.#ui?.render(view, legalActions, {
      isSoloControlsVisible: isPaused === false,
      isNewHandForced,
      isTransitionEnabled: !hasModeChanged,
    });
  }
}
