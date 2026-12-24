/** 수신한 객체의 타입을 각 필드의 값이 `unknown`인 레코드로 좁힙니다. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && Array.isArray(value) === false;
}

/** `null`과 배열을 제외한 객체만 허용합니다. */
export function readObject(value: unknown) {
  if (isRecord(value)) {
    return value;
  }
  throw new TypeError("Expected an object.");
}
