/** 연속된 공백을 하나로 줄이고 최대 24자까지 남기며 이름이 비면 대체 이름을 사용합니다. */
export function sanitizeDisplayName(raw: string, fallback: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, 24) || fallback;
}
