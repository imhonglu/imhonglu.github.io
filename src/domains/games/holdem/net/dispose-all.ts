/**
 * 정리 함수를 등록 역순으로 모두 실행하고 오류를 발생 순서대로 모읍니다.
 *
 * @param errors - 기존 오류 뒤에 정리 오류를 추가할 배열입니다. 생략하면 새 배열을 만듭니다.
 * @returns 정리 오류를 누적한 같은 배열입니다.
 */
export function disposeAll(cleanups: readonly (() => void)[], errors: unknown[] = []): unknown[] {
  for (const cleanup of cleanups.toReversed()) {
    try {
      cleanup();
    } catch (error) {
      errors.push(error);
    }
  }

  return errors;
}
