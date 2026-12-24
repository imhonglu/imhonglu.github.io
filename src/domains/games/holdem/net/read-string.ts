/** 다른 타입의 값을 문자열로 변환하지 않고 문자열만 허용합니다. */
export function readString(value: unknown) {
  if (typeof value === "string") {
    return value;
  }
  throw new TypeError("Expected a string.");
}
