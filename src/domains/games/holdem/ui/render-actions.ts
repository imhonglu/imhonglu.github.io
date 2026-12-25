// cspell:words allin keycap valuetext
import type { LegalActions, PlayerAction, SeatTableView } from "../types/game.ts";
import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";

/** 현재 차례의 액션 영역과 단축키로 누를 수 있는 버튼입니다. */
export interface RenderedActions {
  readonly element: HTMLElement;
  readonly shortcuts: Partial<Record<"f" | "c" | "r", HTMLButtonElement>>;
}

/** 액션 버튼에 용어 설명을 연결하고 클릭은 액션 실행에만 사용합니다. */
function attachActionTerm(control: HTMLButtonElement, type: PlayerAction["type"]) {
  control.dataset.term = `action:${type}`;
  control.dataset.termMode = "hover";
  control.dataset.termDelay = "action";
}

/** 현재 차례에 가능한 액션과 베팅 금액 조절 도구를 반환합니다.
 *
 * @param signal - 차례가 끝날 때 호출자가 중단하면 버튼과 슬라이더의 이벤트 리스너가 해제됩니다.
 */
export function renderActions(
  view: SeatTableView,
  legal: LegalActions,
  labels: HoldemLabels,
  onAction: (action: PlayerAction) => void,
  onPreset: () => void,
  signal: AbortSignal,
): RenderedActions {
  const element = createElement("div", "holdem-actions grid grid-cols-1 gap-3 max-sm:gap-1.5");
  const row = createElement(
    "div",
    "holdem-buttons flex flex-wrap items-center gap-2 max-sm:gap-1.5",
  );
  const shortcuts: RenderedActions["shortcuts"] = {};
  const { canFold, canCheck, callAmount, canBet, canRaise, minBetTo, maxBetTo, canAllIn } = legal;

  function button(name: string, label: string, classes: string, onClick: () => void) {
    return createHoldemButton({
      className: `holdem-${name} ${classes}`,
      label,
      testId: name,
      onClick,
      signal,
    });
  }

  /** 단축키 표시는 버튼의 접근 가능한 이름에서 제외하고, 갱신할 수 있는 레이블을 반환합니다. */
  function addAction(
    key: keyof RenderedActions["shortcuts"],
    type: PlayerAction["type"],
    label: string,
    classes: string,
    onClick: () => void,
  ) {
    const name = type === "raise" ? "action-bet" : `action-${type}`;
    const control = button(name, "", classes, onClick);
    attachActionTerm(control, type);
    const caption = createElement("span", "holdem-action-label", label);
    const keycap = createElement(
      "kbd",
      "holdem-keycap ms-1.5 inline-flex items-center rounded-sm border border-current/30 px-1 py-0.5 font-mono text-xs leading-none opacity-75 max-sm:hidden sm:after:content-[attr(data-shortcut)]",
    );
    keycap.dataset.shortcut = key.toUpperCase();
    // 폴드 버튼은 글자색이 옅어 반투명 단축키의 명도 대비가 낮습니다.
    keycap.classList.toggle("text-ink", key === "f");
    keycap.setAttribute("aria-hidden", "true");
    control.append(caption, keycap);
    shortcuts[key] = control;
    row.append(control);

    return caption;
  }

  if (canFold) {
    addAction("f", "fold", labels.actions.fold, holdemButtons.ghost, () =>
      onAction({ type: "fold" }),
    );
  }

  if (canCheck || callAmount > 0) {
    const type = canCheck ? "check" : "call";
    const label = canCheck ? labels.actions.check : `${labels.actions.call} ${callAmount}`;
    addAction("c", type, label, holdemButtons.checkOrCall, () => onAction({ type }));
  }

  if (canBet || canRaise) {
    const type = canBet ? "bet" : "raise";
    const title = canBet ? labels.actions.bet : labels.raiseTo;
    const slider = createElement(
      "input",
      "holdem-slider h-[44px] min-w-0 flex-1 cursor-pointer accent-ink",
    );
    slider.type = "range";
    slider.min = String(minBetTo);
    slider.max = String(maxBetTo);
    slider.value = slider.min;
    slider.setAttribute("aria-label", title);

    const streetBet = view.seats.find(({ id }) => id === view.viewerSeatId)?.streetBet ?? 0;
    const delta =
      canRaise && streetBet > 0
        ? createElement(
            "span",
            "holdem-sizing-delta shrink-0 text-xs text-ink-muted tabular-nums max-sm:hidden",
          )
        : null;
    const submitLabel = addAction(
      "r",
      type,
      "",
      `${holdemButtons.action} border border-ink bg-ink font-semibold text-canvas`,
      () => onAction({ type, amount: slider.valueAsNumber }),
    );
    const update = () => {
      const total = slider.valueAsNumber;
      submitLabel.textContent = `${title} ${total}`;

      if (delta) {
        delta.textContent = `${labels.addChipsPrefix}${total - streetBet}${labels.addChipsSuffix}`;
        slider.title = `${submitLabel.textContent} (${delta.textContent})`;
        slider.setAttribute("aria-valuetext", slider.title);
      }
    };
    slider.addEventListener("input", update, { signal });
    update();

    const sizing = createElement(
      "div",
      "holdem-sizing flex flex-nowrap items-center gap-2 max-sm:gap-1.5",
    );
    sizing.append(slider);

    if (delta) {
      sizing.append(delta);
    }

    const potAfterCall = view.pot + callAmount;
    const presets: readonly [string, string, number][] = [
      ["half", labels.halfPot, view.currentBet + Math.round(potAfterCall / 2)],
      ["pot", labels.pot, view.currentBet + potAfterCall],
      ["max", labels.max, maxBetTo],
    ];

    for (const [key, label, amount] of presets) {
      sizing.append(
        button(
          `quick-${key}`,
          label,
          `${holdemButtons.base} min-h-[44px] min-w-[44px] shrink-0 rounded-lg border border-transparent bg-panel px-2.5 font-semibold text-ink`,
          () => {
            onPreset();
            slider.value = String(Math.min(maxBetTo, Math.max(minBetTo, amount)));
            update();
          },
        ),
      );
    }

    element.append(sizing);
  }

  if (canAllIn) {
    const allIn = button(
      "action-allin",
      labels.actions["all-in"],
      `${holdemButtons.action} border-2 border-danger bg-danger-surface font-extrabold text-danger shadow-[inset_0_0_0_2px_var(--danger-surface),inset_0_0_0_3px_var(--danger)] enabled:hover:border-danger enabled:hover:bg-danger enabled:hover:text-canvas enabled:hover:shadow-none`,
      () => onAction({ type: "all-in" }),
    );
    attachActionTerm(allIn, "all-in");
    row.append(allIn);
  }

  element.append(row);

  return { element, shortcuts };
}
