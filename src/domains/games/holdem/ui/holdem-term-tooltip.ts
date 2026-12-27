// cspell:words describedby
import type { HoldemTermKey } from "../types/holdem-term-key.ts";
import { createElement } from "./create-element.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { holdemTypography } from "./holdem-typography.ts";
import {
  renderHandExampleChips,
  type HandExampleChipsOptions,
} from "./render-hand-example-chips.ts";

type HoldemTooltipBase = HoldemLabels["terms"][HoldemTermKey];

/** 테이블 툴팁에 표시할 용어 설명과 족보 예시입니다. */
export interface HoldemTooltipContent extends HoldemTooltipBase {
  /** 족보를 결정하는 카드를 강조한 예시입니다. 생략하면 설명만 표시합니다. */
  readonly example?: Pick<HandExampleChipsOptions, "cards" | "coreCount">;
}

/** 홀덤 테이블에서 용어 설명을 찾는 방법과 툴팁을 열고 닫는 시점을 지정합니다. */
export interface HoldemTermTooltipOptions {
  /** 용어 요소와 툴팁을 함께 담는 테이블의 최상위 요소입니다. */
  readonly root: HTMLElement;
  /** `data-term`에 해당하는 설명을 반환합니다. 표시할 수 없는 용어에는 `null`을 반환합니다. */
  readonly resolve: (key: string) => HoldemTooltipContent | null;
  /** 일반 용어에 마우스를 올린 뒤 설명을 열기까지 기다리는 시간(밀리초)입니다.
   *
   * @defaultValue `100`
   */
  readonly hoverDelayMs?: number;
  /** `data-term-delay="action"`인 버튼에 마우스를 올린 뒤 설명을 열기까지 기다리는 시간(밀리초)입니다.
   *
   * @defaultValue `260`
   */
  readonly actionHoverDelayMs?: number;
  /** 용어와 툴팁 사이를 이동할 수 있도록 닫기를 미루는 시간(밀리초)입니다.
   *
   * @defaultValue `120`
   */
  readonly leaveDelayMs?: number;
}

/** 현재 설명을 연 방식과 닫을 때 복원할 접근성 속성입니다. */
interface ActiveTerm {
  readonly trigger: HTMLElement;
  readonly key: string;
  readonly mode: "hover" | "focus" | "pinned";
  readonly description: string | null;
  readonly expanded: string | null;
}

/** 같은 용어가 여러 곳에 있어도 교체 전과 같은 위치의 요소만 연결합니다. */
function matchesTerm(node: HTMLElement, active: ActiveTerm) {
  return (
    node.dataset.term === active.key && node.dataset.focusKey === active.trigger.dataset.focusKey
  );
}

let nextTooltipId = 0;

function isWithin(element: HTMLElement, target: EventTarget | null) {
  return target instanceof Node && element.contains(target);
}

function restoreAttribute(element: HTMLElement, name: string, value: string | null) {
  if (value === null) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value);
  }
}

/** 뷰포트 안에서 용어 위에 툴팁을 배치하고, 위쪽 공간이 부족하면 아래에 표시합니다. */
function positionTooltip(
  layer: HTMLElement,
  trigger: HTMLElement,
  rect = trigger.getBoundingClientRect(),
) {
  // 이전 위치가 화면 오른쪽 끝이면 실제 너비보다 좁게 측정될 수 있습니다.
  layer.style.left = "0px";
  const width = layer.offsetWidth || 288;
  const height = layer.offsetHeight || 96;
  const maxLeft = Math.max(8, window.innerWidth - width - 8);
  const maxTop = Math.max(8, window.innerHeight - height - 8);
  const left = rect.left + (rect.width - width) / 2;
  const above = rect.top - height - 8;
  const top = above < 8 ? rect.bottom + 8 : above;

  layer.style.left = `${Math.round(Math.max(8, Math.min(left, maxLeft)))}px`;
  layer.style.top = `${Math.round(Math.max(8, Math.min(top, maxTop)))}px`;
}

function renderContent(
  layer: HTMLElement,
  { title, badge, summary, example }: HoldemTooltipContent,
) {
  const header = createElement("div", "flex flex-wrap items-center gap-1.5");
  header.append(
    createElement("strong", `${holdemTypography.panelTitle} break-keep text-ink`, title),
    createElement(
      "span",
      `${holdemTypography.microLabel} rounded-md bg-panel px-2 py-0.5 text-ink-muted`,
      badge,
    ),
  );
  layer.replaceChildren(header, createElement("p", "mt-1 text-xs leading-relaxed", summary));

  if (example) {
    layer.append(renderHandExampleChips({ ...example, containerClasses: "mt-2" }));
  }
}

/** 테이블의 여러 용어에 하나의 툴팁을 공유하며 키보드와 포인터 입력을 처리합니다. */
export class HoldemTermTooltip {
  readonly #options: HoldemTermTooltipOptions;
  readonly #lifetime = new AbortController();
  readonly #layer = createElement(
    "div",
    "holdem-term-tooltip fixed top-0 left-0 z-30 max-h-[min(60dvh,20rem)] max-w-[min(18rem,calc(100vw-1rem))] overflow-y-auto rounded-lg border border-line-strong bg-elevated px-3 py-2 text-left text-xs leading-relaxed text-ink shadow-modal",
  );
  #active: ActiveTerm | null = null;
  #focusedTrigger: HTMLElement | null = null;
  #pointerTarget: HTMLElement | null = null;
  #showTimer: ReturnType<typeof setTimeout> | undefined;
  #leaveTimer: ReturnType<typeof setTimeout> | undefined;

  /** 테이블에 툴팁을 연결해 나중에 추가되는 용어에도 설명을 제공합니다.
   *
   * @remarks
   * 이 인스턴스가 테이블, 문서, 창의 이벤트 리스너를 관리합니다.
   * 호출자는 테이블을 제거할 때 `dispose()`를 호출해야 합니다.
   *
   * @throws 연결에 실패하면 등록한 리스너와 툴팁을 제거한 뒤 원래 오류를 동기적으로 던집니다.
   */
  constructor(options: HoldemTermTooltipOptions) {
    this.#options = options;
    const { root } = options;
    this.#layer.id = `holdem-term-tooltip-${++nextTooltipId}`;
    this.#layer.setAttribute("role", "tooltip");
    this.#layer.hidden = true;

    try {
      root.append(this.#layer);
      this.#listen(root);
    } catch (error) {
      this.#lifetime.abort();
      this.#layer.remove();
      throw error;
    }
  }

  /** 테이블과 문서, 창의 리스너를 하나의 신호로 함께 해제할 수 있게 등록합니다. */
  #listen(root: HTMLElement) {
    const { signal } = this.#lifetime;
    const capture = { signal, capture: true };
    const clearPointerTarget = () => {
      this.#pointerTarget = null;
    };

    root.addEventListener("pointerover", (event) => this.#onPointer(event), { signal });
    root.addEventListener("pointerout", (event) => this.#onPointer(event), { signal });
    root.addEventListener(
      "pointerdown",
      (event) => {
        this.#pointerTarget = this.#trigger(event.target);
      },
      capture,
    );
    document.addEventListener("pointerup", clearPointerTarget, capture);
    document.addEventListener("pointercancel", clearPointerTarget, capture);
    root.addEventListener("focusin", (event) => this.#onFocus(event), { signal });
    root.addEventListener(
      "focusout",
      (event) => {
        this.#focusedTrigger = null;

        if (this.#active?.mode === "focus" && !this.#isInside(event.relatedTarget)) {
          this.#closeActive();
        }
      },
      { signal },
    );
    document.addEventListener(
      "click",
      (event) => {
        clearPointerTarget();

        if (!this.#isInside(event.target)) {
          this.hide();
        }
      },
      capture,
    );
    // 액션을 실행하면 클릭한 버튼이 교체될 수 있어 캡처 단계에서 처리합니다.
    root.addEventListener("click", (event) => this.#onClick(event), capture);
    document.addEventListener(
      "keydown",
      (event) => {
        clearPointerTarget();

        // 툴팁을 닫을 때 테이블의 Escape 단축키까지 실행되지 않도록 합니다.
        if (event.key === "Escape" && this.isOpen()) {
          this.hide();
          event.preventDefault();
          event.stopPropagation();
        }
      },
      capture,
    );
    window.addEventListener("scroll", (event) => this.#onScroll(event), capture);
    window.addEventListener("resize", () => this.hide(), { signal });
  }

  /** 현재 용어 설명이 보이는지 반환합니다. */
  isOpen(): boolean {
    return !this.#layer.hidden;
  }

  /** 열기 예약을 취소하고 고정 여부와 관계없이 툴팁을 닫습니다. */
  hide(): void {
    clearTimeout(this.#showTimer);
    this.#closeActive();
  }

  /** 열린 방식을 유지하며 용어 설명과 위치를 갱신하고, 설명이 사라지면 닫습니다. */
  refresh(): void {
    const active = this.#active;

    if (!active) {
      return;
    }

    const { root, resolve } = this.#options;
    const { key, mode } = active;
    const content = resolve(key);
    const trigger = root.contains(active.trigger)
      ? active.trigger
      : Array.from(root.querySelectorAll<HTMLElement>("[data-term]")).find((node) =>
          matchesTerm(node, active),
        );

    if (!content || !trigger?.isConnected || trigger.dataset.term !== key) {
      this.#closeActive();

      return;
    }

    if (trigger !== active.trigger) {
      this.#detachTrigger(active);
      this.#attachTrigger(trigger, key, mode);
    }

    renderContent(this.#layer, content);
    positionTooltip(this.#layer, trigger);
  }

  /** 테이블 갱신 후 같은 용어를 따라 툴팁을 옮기고 사라지거나 바뀐 용어의 설명은 닫습니다. */
  sync(): void {
    const { root } = this.#options;

    if (!this.#lifetime.signal.aborted && this.#layer.parentElement !== root) {
      root.append(this.#layer);
    }

    if (this.#active) {
      const { trigger, key } = this.#active;

      if (trigger.isConnected && root.contains(trigger) && trigger.dataset.term === key) {
        positionTooltip(this.#layer, trigger);
      } else {
        this.hide();
      }
    }
  }

  /** 이벤트 리스너와 타이머를 해제하고 테이블에서 툴팁을 제거합니다. */
  dispose(): void {
    this.hide();
    this.#lifetime.abort();
    this.#layer.remove();
    this.#focusedTrigger = null;
    this.#pointerTarget = null;
  }

  /** 이벤트 대상에서 가장 가까운 테이블 안의 용어 요소를 찾습니다. */
  #trigger(target: EventTarget | null) {
    const trigger = target instanceof Element ? target.closest<HTMLElement>("[data-term]") : null;

    return trigger && this.#options.root.contains(trigger) ? trigger : null;
  }

  /** 이벤트 대상이 툴팁이나 현재 설명 중인 용어 안에 있는지 반환합니다. */
  #isInside(target: EventTarget | null) {
    return (
      isWithin(this.#layer, target) ||
      (this.#active !== null && isWithin(this.#active.trigger, target))
    );
  }

  /** 외부를 스크롤할 때는 화면에 남은 용어 중 포커스를 두거나 고정한 용어의 설명만 유지합니다. */
  #onScroll(event: Event) {
    if (isWithin(this.#layer, event.target)) {
      return;
    }

    clearTimeout(this.#showTimer);

    if (!this.#active) {
      return;
    }

    if (this.#active.mode === "hover") {
      this.#closeActive();

      return;
    }

    const { trigger } = this.#active;
    const rect = trigger.getBoundingClientRect();
    const isVisible =
      rect.bottom > 0 &&
      rect.top < window.innerHeight &&
      rect.right > 0 &&
      rect.left < window.innerWidth;

    if (isVisible) {
      positionTooltip(this.#layer, trigger, rect);
    } else {
      this.#closeActive();
    }
  }

  /** 다른 용어로 키보드 포커스를 옮기면 고정한 설명도 새 용어의 설명으로 바꿉니다. */
  #onFocus(event: FocusEvent) {
    const trigger = this.#trigger(event.target);

    if (!trigger || this.#pointerTarget === trigger) {
      return;
    }

    this.#focusedTrigger = trigger;

    const active = this.#active;

    // 언어 전환으로 버튼을 교체한 직후에는 포커스 복원이 고정 상태를 덮어쓰지 않게 합니다.
    if (
      active?.mode === "pinned" &&
      (active.trigger === trigger || (!active.trigger.isConnected && matchesTerm(trigger, active)))
    ) {
      return;
    }

    clearTimeout(this.#showTimer);
    this.#show(trigger, "focus");
  }

  /** 클릭으로 고정할 수 있는 용어만 열고 액션 버튼의 클릭은 그대로 전달합니다. */
  #onClick(event: MouseEvent) {
    const trigger = this.#trigger(event.target);

    if (!trigger) {
      return;
    }

    const isPinned = this.#active?.mode === "pinned" && this.#active.trigger === trigger;

    if (trigger.dataset.termMode === "hover" || isPinned) {
      this.hide();
    } else {
      clearTimeout(this.#showTimer);
      this.#show(trigger, "pinned");
    }
  }

  /** 마우스가 같은 용어나 툴팁 안에서 움직이는 동안에는 열고 닫는 시점을 바꾸지 않습니다. */
  #onPointer(event: PointerEvent) {
    const isMouse = event.pointerType === "mouse" || event.pointerType === "";

    if (!isMouse || this.#active?.mode === "pinned") {
      return;
    }

    const target = isWithin(this.#layer, event.target) ? this.#layer : this.#trigger(event.target);

    if (!target || isWithin(target, event.relatedTarget)) {
      return;
    }

    clearTimeout(this.#showTimer);

    if (event.type === "pointerout") {
      const isLeaving = target === this.#layer || target === this.#active?.trigger;

      if (isLeaving && this.#active?.mode === "hover") {
        clearTimeout(this.#leaveTimer);
        this.#leaveTimer = setTimeout(() => this.#endHover(), this.#options.leaveDelayMs ?? 120);
      }

      return;
    }

    if (target === this.#layer || target === this.#active?.trigger) {
      clearTimeout(this.#leaveTimer);

      return;
    }

    const { actionHoverDelayMs = 260, hoverDelayMs = 100 } = this.#options;
    const delay = target.dataset.termDelay === "action" ? actionHoverDelayMs : hoverDelayMs;
    const key = target.dataset.term;
    this.#showTimer = setTimeout(() => {
      if (target.dataset.term === key) {
        this.#show(target, "hover");
      }
    }, delay);
  }

  /** 호버가 끝나면 키보드 포커스가 남아 있는 용어의 설명을 복원합니다. */
  #endHover() {
    this.#closeActive();
    const trigger = this.#focusedTrigger;

    if (trigger?.isConnected && trigger === document.activeElement) {
      this.#show(trigger, "focus");
    }
  }

  /** 마우스를 올리거나 키보드 포커스를 두거나 클릭으로 고정한 용어의 설명을 엽니다.
   *
   * @remarks
   * 설명이 열린 동안 용어에 `aria-describedby`를 연결합니다.
   * 용어 설명 전용 버튼을 고정한 경우에만 `aria-expanded`를 변경합니다.
   */
  #show(trigger: HTMLElement, mode: ActiveTerm["mode"]) {
    const key = trigger.dataset.term;

    if (key === undefined || !trigger.isConnected || !this.#options.root.contains(trigger)) {
      return;
    }

    const content = this.#options.resolve(key);

    if (!content) {
      return;
    }

    this.#closeActive();
    this.#attachTrigger(trigger, key, mode);
    renderContent(this.#layer, content);
    this.#layer.hidden = false;
    positionTooltip(this.#layer, trigger);
  }

  /** 설명을 연결하기 전의 접근성 속성을 보관합니다. */
  #attachTrigger(trigger: HTMLElement, key: string, mode: ActiveTerm["mode"]) {
    const description = trigger.getAttribute("aria-describedby");
    const expanded = trigger.getAttribute("aria-expanded");
    this.#active = { trigger, key, mode, description, expanded };
    const id = this.#layer.id;
    trigger.setAttribute("aria-describedby", description ? `${description} ${id}` : id);

    if (mode === "pinned" && trigger instanceof HTMLButtonElement) {
      trigger.setAttribute("aria-expanded", "true");
    }
  }

  #detachTrigger({ trigger, description, expanded, mode }: ActiveTerm) {
    restoreAttribute(trigger, "aria-describedby", description);

    if (mode === "pinned" && trigger instanceof HTMLButtonElement) {
      restoreAttribute(trigger, "aria-expanded", expanded);
    }
  }

  /** 다음 용어의 열기 예약은 유지한 채 현재 설명을 닫고 접근성 속성을 복원합니다. */
  #closeActive() {
    if (!this.#active) {
      return;
    }

    clearTimeout(this.#leaveTimer);
    this.#layer.hidden = true;
    this.#detachTrigger(this.#active);
    this.#active = null;
  }
}
