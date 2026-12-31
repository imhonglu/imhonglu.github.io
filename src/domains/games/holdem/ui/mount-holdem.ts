import { HoldemApp, type HoldemAppOptions } from "./holdem-app.ts";

/** 테이블 설정과 공통 이벤트 보고 방식, 멀티플레이 서비스를 지정합니다. */
export interface HoldemMountOptions extends HoldemAppOptions {}

/**
 * 솔로와 P2P 모드가 공유하는 테이블을 마운트합니다.
 *
 * @returns 두 모드와 UI의 자원을 정리하는 함수입니다. 다시 호출해도 추가 동작은 없습니다.
 * P2P 세션과 연결은 백그라운드에서 종료하며 정리 함수는 종료 완료를 기다리지 않습니다.
 * 비동기 종료에 실패하면 `close-failed` 코드로 `ui-notice` 이벤트를 보냅니다.
 *
 * @throws `AggregateError` 초기화와 정리가 모두 실패하거나 자원 정리 중 오류가 여러 건 발생하면 동기적으로 던집니다.
 * 오류가 하나뿐이면 그대로 다시 던집니다.
 */
export function mountHoldem(container: HTMLElement, options: HoldemMountOptions = {}): () => void {
  const app = new HoldemApp(container, options);
  return () => app.dispose();
}
