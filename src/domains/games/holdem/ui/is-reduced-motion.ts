/** 사용자가 모션 감소를 설정했는지 확인합니다. 설정을 알 수 없으면 `false`를 반환합니다. */
export function isReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
