/** 수신한 값이 일반 객체이거나 프로토타입이 없는 객체인지 확인합니다. */
function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * 필드를 읽지 않고 평면 객체 원본을 반환합니다.
 *
 * @throws `TypeError` 평면 객체가 아니면 지정한 메시지로 동기적으로 던집니다.
 */
export function readObject(
  value: unknown,
  message = "Expected an object.",
): Record<string, unknown> {
  if (isRecord(value)) {
    return value;
  }
  throw new TypeError(message);
}

/**
 * 객체가 직접 소유한 필드만 한 번 읽고, 없으면 `undefined`를 반환합니다.
 *
 * @throws 필드의 getter가 던진 예외를 동기적으로 전파합니다.
 */
export function readOwn(record: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

/**
 * 객체가 직접 소유한 필수 필드의 값을 한 번 읽어 반환합니다.
 *
 * @throws `TypeError` 객체가 필드를 직접 소유하지 않으면 동기적으로 던집니다.
 * @throws 필드의 getter가 던진 예외를 동기적으로 전파합니다.
 */
export function readRequiredOwn(record: Record<string, unknown>, key: string): unknown {
  if (!Object.hasOwn(record, key)) {
    throw new TypeError("Expected an own property.");
  }

  return record[key];
}
