// cspell:words describedby
import { createElement } from "./create-element.ts";

/** Optional mini five-card example for a hand category. */
export interface HoldemTooltipExample {
  /** Space-separated card tokens such as "A♠ K♦ J♣ 7♥ 2♠". */
  readonly cards: string;
  /** Number of leading core cards highlighted on the caution surface. */
  readonly coreCount: number;
}

/** Localized glossary content shown for one term key. */
export interface HoldemTooltipContent {
  readonly title: string;
  readonly badge: string;
  readonly summary: string;
  readonly example?: HoldemTooltipExample;
}

/** Configuration for the delegated table term tooltip controller. */
export interface HoldemTermTooltipOptions {
  /** Contains the floating layer and all term triggers. */
  readonly root: HTMLElement;
  /** Resolves a data-term key, returning null for unknown terms. */
  readonly resolve: (key: string) => HoldemTooltipContent | null;
  /** Hover delay for passive terms, in milliseconds. Defaults to 100. */
  readonly hoverDelayMs?: number;
  /** Hover delay for action buttons, in milliseconds. Defaults to 260. */
  readonly actionHoverDelayMs?: number;
  /** Grace period for crossing the gap to the tooltip, in milliseconds. Defaults to 120. */
  readonly leaveDelayMs?: number;
}

/** Keeps the trigger's original accessibility attributes across a temporary description. */
interface ActiveTerm {
  readonly trigger: HTMLElement;
  readonly key: string;
  readonly mode: "hover" | "focus" | "pinned";
  readonly description: string | null;
  readonly expanded: string | null;
}

let nextTooltipId = 0;

function contains(element: HTMLElement, target: EventTarget | null) {
  return target instanceof Node && element.contains(target);
}

function restoreAttribute(element: HTMLElement, name: string, value: string | null) {
  if (value === null) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value);
  }
}

/** Measures the visible layer in viewport coordinates before choosing a side. */
function positionTooltip(layer: HTMLElement, trigger: HTMLElement) {
  const rect = trigger.getBoundingClientRect();
  // Reset the previous inset so a right-edge placement cannot shrink the next measurement.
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

/** Renders the same core-card and suit cues as the rules guide. */
function renderContent(
  layer: HTMLElement,
  { title, badge, summary, example }: HoldemTooltipContent,
) {
  const header = createElement("div", "flex flex-wrap items-center gap-1.5");
  header.append(
    createElement("strong", "text-sm leading-snug font-bold break-keep", title),
    createElement(
      "span",
      "rounded-sm bg-panel px-1.5 py-0.5 text-xs font-medium text-ink-muted",
      badge,
    ),
  );
  layer.replaceChildren(header, createElement("p", "mt-1 text-xs leading-relaxed", summary));
  if (!example) {
    return;
  }

  const chips = createElement("div", "mt-2 flex flex-wrap gap-1");
  for (const [index, card] of example.cards.split(" ").entries()) {
    // Dark danger on caution measures 4.22:1; using dark canvas keeps red chips at 6.0:1 AA.
    const surface =
      index < example.coreCount
        ? "border-caution bg-caution-surface dark:bg-canvas dark:ring-1 dark:ring-caution/50"
        : "border-line bg-canvas";
    const color = /[♥♦]/u.test(card) ? "text-danger" : "text-ink";
    const chip = createElement(
      "span",
      `rounded-xs border px-1.5 py-0.5 font-mono text-xs leading-none font-semibold ${surface} ${color}`,
      card,
    );
    chip.lang = "en";
    chips.append(chip);
  }
  layer.append(chips);
}

/** Shares one viewport-fixed glossary layer across the table's replaceable controls. */
export class HoldemTermTooltip {
  readonly #options: HoldemTermTooltipOptions;
  readonly #lifetime = new AbortController();
  readonly #layer = createElement(
    "div",
    "holdem-term-tooltip fixed top-0 left-0 z-30 max-w-[min(18rem,calc(100vw-1rem))] rounded-md border border-line-strong bg-elevated px-3 py-2 text-left text-xs leading-relaxed text-ink shadow-modal",
  );
  #active: ActiveTerm | null = null;
  #showTimer: ReturnType<typeof setTimeout> | undefined;
  #leaveTimer: ReturnType<typeof setTimeout> | undefined;
  #press: { trigger: HTMLElement; time: number } | null = null;

  /** Mounts the layer and delegates input for current and future descendants. */
  constructor(options: HoldemTermTooltipOptions) {
    this.#options = options;
    const { root } = options;
    this.#layer.id = `holdem-term-tooltip-${++nextTooltipId}`;
    this.#layer.setAttribute("role", "tooltip");
    this.#layer.hidden = true;
    root.append(this.#layer);

    const { signal } = this.#lifetime;
    const capture = { signal, capture: true };
    root.addEventListener("pointerover", (event) => this.#onPointer(event), { signal });
    root.addEventListener("pointerout", (event) => this.#onPointer(event), { signal });
    root.addEventListener(
      "pointerdown",
      (event) => {
        const trigger = this.#trigger(event.target);
        this.#press = trigger && { trigger, time: Date.now() };
      },
      capture,
    );
    root.addEventListener("focusin", (event) => this.#onFocus(event), { signal });
    root.addEventListener(
      "focusout",
      (event) => {
        if (this.#active?.mode !== "pinned" && !this.#inside(event.relatedTarget)) {
          this.hide();
        }
      },
      { signal },
    );
    document.addEventListener(
      "click",
      (event) => {
        this.#press = null;
        if (!this.#inside(event.target)) {
          this.hide();
        }
      },
      capture,
    );
    // Run before action handlers can replace the clicked button. Leave the click untouched.
    root.addEventListener("click", (event) => this.#onClick(event), capture);
    // Document capture consumes only an open tooltip's Escape before the table's window shortcut.
    document.addEventListener(
      "keydown",
      (event) => {
        this.#press = null;
        if (event.key === "Escape" && this.isOpen()) {
          this.hide();
          event.preventDefault();
          event.stopPropagation();
        }
      },
      capture,
    );
    window.addEventListener(
      "scroll",
      (event) => {
        if (!contains(this.#layer, event.target)) {
          this.hide();
        }
      },
      capture,
    );
    window.addEventListener("resize", () => this.hide(), { signal });
  }

  /** Whether a term is currently visible. */
  isOpen(): boolean {
    return !this.#layer.hidden;
  }

  /** Cancels hover intent and dismisses even a pinned term. */
  hide(): void {
    clearTimeout(this.#showTimer);
    this.#closeActive();
  }

  /** Drops stale descriptions after table updates replace or reuse trigger nodes. */
  sync(): void {
    const { root } = this.#options;
    if (!this.#lifetime.signal.aborted && this.#layer.parentElement !== root) {
      this.hide();
      root.append(this.#layer);
    }
    if (this.#active) {
      const { trigger, key } = this.#active;
      if (!trigger.isConnected || !root.contains(trigger) || trigger.dataset.term !== key) {
        this.hide();
      }
    }
  }

  /** Releases the table and document listeners, timers and floating layer. */
  dispose(): void {
    this.hide();
    this.#lifetime.abort();
    this.#layer.remove();
    this.#press = null;
  }

  #trigger(target: EventTarget | null) {
    const trigger = target instanceof Element ? target.closest<HTMLElement>("[data-term]") : null;
    return trigger && this.#options.root.contains(trigger) ? trigger : null;
  }

  #inside(target: EventTarget | null) {
    return (
      contains(this.#layer, target) ||
      (this.#active !== null && contains(this.#active.trigger, target))
    );
  }

  /** Pointer focus precedes click. Let the click decide whether to pin or run an action. */
  #onFocus(event: FocusEvent) {
    const trigger = this.#trigger(event.target);
    if (!trigger || this.#active?.mode === "pinned") {
      return;
    }
    if (this.#press?.trigger !== trigger || Date.now() - this.#press.time > 500) {
      this.#show(trigger, "focus");
    }
  }

  /** Only passive terms can be pinned. */
  #onClick(event: MouseEvent) {
    const trigger = this.#trigger(event.target);
    if (!trigger) {
      return;
    }
    const isPinned = this.#active?.mode === "pinned" && this.#active.trigger === trigger;
    if (trigger.dataset.termMode === "hover" || isPinned) {
      this.hide();
    } else {
      this.#show(trigger, "pinned");
    }
  }

  /** Ignores movement between children of the same trigger or layer. */
  #onPointer(event: PointerEvent) {
    const isMouse = event.pointerType === "mouse" || event.pointerType === "";
    if (!isMouse || this.#active?.mode === "pinned") {
      return;
    }
    const target = contains(this.#layer, event.target) ? this.#layer : this.#trigger(event.target);
    if (!target || contains(target, event.relatedTarget)) {
      return;
    }

    clearTimeout(this.#showTimer);
    if (event.type === "pointerout") {
      const isLeaving = target === this.#layer || target === this.#active?.trigger;
      if (isLeaving && this.#active?.mode === "hover") {
        clearTimeout(this.#leaveTimer);
        this.#leaveTimer = setTimeout(() => this.#closeActive(), this.#options.leaveDelayMs ?? 120);
      }
      return;
    }
    if (target === this.#layer || target === this.#active?.trigger) {
      clearTimeout(this.#leaveTimer);
      return;
    }

    const { actionHoverDelayMs = 260, hoverDelayMs = 100 } = this.#options;
    const delay = target.dataset.termMode === "hover" ? actionHoverDelayMs : hoverDelayMs;
    const key = target.dataset.term;
    this.#showTimer = setTimeout(() => {
      if (target.dataset.term === key) {
        this.#show(target, "hover");
      }
    }, delay);
  }

  /** Resolves content only after hover intent, including a fresh check for detached controls. */
  #show(trigger: HTMLElement, mode: ActiveTerm["mode"]) {
    const key = trigger.dataset.term;
    if (key === undefined || !trigger.isConnected || !this.#options.root.contains(trigger)) {
      return;
    }
    const content = this.#options.resolve(key);
    if (!content) {
      return;
    }

    this.hide();
    const description = trigger.getAttribute("aria-describedby");
    const expanded = trigger.getAttribute("aria-expanded");
    this.#active = { trigger, key, mode, description, expanded };
    renderContent(this.#layer, content);
    this.#layer.hidden = false;
    positionTooltip(this.#layer, trigger);
    const id = this.#layer.id;
    trigger.setAttribute("aria-describedby", description ? `${description} ${id}` : id);
    if (mode === "pinned" && trigger instanceof HTMLButtonElement) {
      trigger.setAttribute("aria-expanded", "true");
    }
  }

  /** A previous term's leave delay must not cancel hover intent on the next term. */
  #closeActive() {
    clearTimeout(this.#leaveTimer);
    this.#layer.hidden = true;
    if (this.#active) {
      const { trigger, description, expanded, mode } = this.#active;
      restoreAttribute(trigger, "aria-describedby", description);
      if (mode === "pinned" && trigger instanceof HTMLButtonElement) {
        restoreAttribute(trigger, "aria-expanded", expanded);
      }
      this.#active = null;
    }
  }
}
