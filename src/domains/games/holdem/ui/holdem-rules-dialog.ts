// cspell:words haspopup
import { bindDialogDismiss } from "./bind-dialog-dismiss.ts";
import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import { createHoldemIcon } from "./create-holdem-icon.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";
import { renderRulesGuide } from "./render-rules-guide.ts";

/** 규칙 가이드에 표시할 문구와 가이드를 열기 전의 동작을 지정합니다. */
export interface HoldemRulesDialogOptions {
  readonly labels: HoldemLabels;
  /** 가이드를 열거나 새 언어로 다시 그리기 전에 용어 설명을 숨깁니다. */
  readonly onOpen: () => void;
}

/** 테이블의 턴과 독립적으로 규칙 가이드의 표시 상태와 키보드 포커스를 관리합니다. */
export class HoldemRulesDialog {
  readonly #lifetime = new AbortController();
  #dialogAbort?: AbortController;
  #labels: HoldemLabels;
  readonly #onOpen: () => void;
  readonly #dialog = createElement(
    "div",
    "holdem-dialog-backdrop fixed inset-0 z-20 grid place-items-center bg-ink/45 p-4 backdrop-blur-xs empty:hidden motion-safe:animate-[holdem-overlay-in_var(--duration-normal)_var(--ease-out)]",
    "",
    "dialog-backdrop",
  );

  /** 테이블 툴바에 배치할 규칙 버튼입니다. */
  readonly toggleButton: HTMLButtonElement;
  readonly #toggleLabel = createElement("span", "holdem-rules-label sr-only");

  /** 툴바의 규칙 버튼과 테이블에 배치할 배경을 준비합니다. */
  constructor({ labels, onOpen }: HoldemRulesDialogOptions) {
    this.#labels = labels;
    this.#onOpen = onOpen;
    const { signal } = this.#lifetime;
    this.toggleButton = createHoldemButton({
      className: `holdem-rules-toggle ${holdemButtons.toolbarUtility}`,
      label: "",
      testId: "rules-toggle",
      onClick: () => this.toggle(),
      signal,
    });
    const icon = createElement(
      "span",
      "holdem-rules-icon inline-flex size-4 flex-none items-center justify-center",
    );
    icon.setAttribute("aria-hidden", "true");
    icon.append(createHoldemIcon("question-circle", 16));
    this.toggleButton.append(icon, this.#toggleLabel);
    this.#applyToggleLabel();
    this.toggleButton.setAttribute("aria-haspopup", "dialog");
    this.toggleButton.setAttribute("aria-expanded", "false");
  }

  /** 테이블의 마지막 자식으로 배치할 가이드 배경입니다. */
  get backdrop(): HTMLElement {
    return this.#dialog;
  }

  /** 테이블 단축키와 용어 설명을 차단해야 하는지 반환합니다. */
  isOpen(): boolean {
    return this.#dialog.childElementCount > 0;
  }

  /** 규칙 버튼과 열린 가이드의 언어를 바꾸고 선택한 탭과 포커스를 유지합니다. */
  setLocale(labels: HoldemLabels): void {
    if (this.#lifetime.signal.aborted) {
      return;
    }

    this.#labels = labels;
    this.#applyToggleLabel();
    if (this.isOpen()) {
      this.toggle(true);
    }
  }

  /** 모바일에서 문구를 숨겨도 버튼 이름을 알 수 있도록 접근성 이름과 툴팁을 함께 바꿉니다. */
  #applyToggleLabel() {
    const { toggle } = this.#labels.rules;
    this.#toggleLabel.textContent = toggle;
    this.toggleButton.setAttribute("aria-label", toggle);
    this.toggleButton.title = toggle;
  }

  /** 가이드를 열거나 닫습니다. 열림 여부를 생략하면 현재 상태를 반전합니다. */
  toggle(isOpen = !this.isOpen()): void {
    if (this.#lifetime.signal.aborted) {
      return;
    }

    if (!isOpen) {
      this.#dialogAbort?.abort();
      this.#dialogAbort = undefined;
      this.#dialog.replaceChildren();
      this.toggleButton.setAttribute("aria-expanded", "false");
      this.toggleButton.focus();

      return;
    }

    const selectedIndex = Array.from(this.#dialog.querySelectorAll('[role="tab"]')).findIndex(
      (tab) => tab.getAttribute("aria-selected") === "true",
    );
    const active = document.activeElement;
    const focusedRole = this.#dialog.contains(active) ? active?.getAttribute("role") : null;
    this.#onOpen();
    this.#dialogAbort?.abort();
    this.#dialogAbort = new AbortController();
    const { signal } = this.#dialogAbort;
    const guide = renderRulesGuide(this.#labels, () => this.toggle(false), signal);
    const tab = guide.querySelectorAll<HTMLButtonElement>('[role="tab"]')[selectedIndex];

    if (selectedIndex > 0) {
      tab?.click();
    }

    this.#dialog.replaceChildren(guide);
    this.toggleButton.setAttribute("aria-expanded", "true");
    bindDialogDismiss({
      backdrop: this.#dialog,
      signal,
      onDismiss: () => this.toggle(false),
    });
    window.addEventListener("keydown", (event) => this.#handleKeydown(event), { signal });

    if (focusedRole === "tabpanel") {
      guide.querySelector<HTMLElement>('[role="tabpanel"]')?.focus();
    } else if (focusedRole === "tab" && tab) {
      tab.focus();
    } else {
      guide.querySelector("button")?.focus();
    }
  }

  /** 포커스를 옮기지 않고 가이드와 버튼을 제거하고 모든 리스너를 해제합니다. */
  dispose(): void {
    this.#lifetime.abort();
    this.#dialogAbort?.abort();
    this.#dialog.replaceChildren();
    this.toggleButton.setAttribute("aria-expanded", "false");
    this.#dialog.remove();
    this.toggleButton.remove();
  }

  /** Tab과 Shift+Tab이 가이드 양 끝을 넘을 때 포커스를 순환합니다. */
  #handleKeydown(event: KeyboardEvent) {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.key !== "Tab"
    ) {
      return;
    }

    const first = this.#dialog.querySelector("button");
    const last = this.#dialog.querySelector<HTMLElement>('[role="tabpanel"]');

    if (document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }
}
