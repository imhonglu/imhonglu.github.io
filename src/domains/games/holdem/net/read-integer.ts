/** 최솟값 이상 최댓값 이하인 안전한 정수만 허용하며 기본 범위는 0 이상입니다. */
export function readInteger(value: unknown, min = 0, max = Infinity) {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max) {
    return value;
  }
  throw new RangeError("Expected an integer in range.");
}
