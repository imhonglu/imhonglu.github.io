/** 다이얼로그 닫기 입력을 받을 대상과 입력별 허용 조건입니다. */
export interface BindDialogDismissOptions {
  readonly backdrop: HTMLElement;
  readonly signal: AbortSignal;
  readonly onDismiss: (reason: "escape" | "backdrop") => void;
  /**
   * Escape 키로 닫을 수 있는지 판단합니다.
   * 생략하거나 `true`를 반환하면 허용하고 `false`를 반환할 때만 차단합니다.
   */
  readonly canDismissEscape?: () => boolean;
  /**
   * 배경 클릭으로 닫을 수 있는지 판단합니다.
   * 생략하거나 `true`를 반환하면 허용하고 `false`를 반환할 때만 차단합니다.
   */
  readonly canDismissBackdrop?: () => boolean;
}

/** 신호가 중단될 때까지 Escape와 배경 직접 클릭을 닫기 요청으로 전달합니다. */
export function bindDialogDismiss({
  backdrop,
  signal,
  onDismiss,
  canDismissEscape,
  canDismissBackdrop,
}: BindDialogDismissOptions): void {
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.defaultPrevented) {
        return;
      }

      // IME 조합을 취소하는 Escape로 다이얼로그가 닫히지 않도록 합니다.
      // 조합 경계에서는 isComposing이 false여도 keyCode가 229일 수 있습니다.
      // https://developer.mozilla.org/en-US/docs/Web/API/Element/keydown_event#keydown_events_with_ime
      // oxlint-disable-next-line typescript/no-deprecated
      const isImeComposing = event.isComposing || event.keyCode === 229;

      if (
        isImeComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.repeat ||
        event.key !== "Escape" ||
        canDismissEscape?.() === false
      ) {
        return;
      }

      event.preventDefault();
      onDismiss("escape");
    },
    { signal },
  );

  let hasPointerDown = false;
  let isBackdropPointerDown = false;

  backdrop.addEventListener(
    "pointerdown",
    (event) => {
      hasPointerDown = true;
      isBackdropPointerDown = event.target === backdrop;
    },
    { signal },
  );

  backdrop.addEventListener(
    "click",
    (event) => {
      const isDraggedFromChild = hasPointerDown && !isBackdropPointerDown;
      hasPointerDown = false;
      isBackdropPointerDown = false;

      if (isDraggedFromChild || event.target !== backdrop || canDismissBackdrop?.() === false) {
        return;
      }

      onDismiss("backdrop");
    },
    { signal },
  );
}
