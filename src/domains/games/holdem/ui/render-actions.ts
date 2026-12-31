// cspell:words allin keycap valuetext
import type { LegalActions, PlayerAction, SeatTableView } from "../types/game.ts";
import { createElement } from "./create-element.ts";
import { createHoldemButton } from "./create-holdem-button.ts";
import type { HoldemLabels } from "./get-holdem-labels.ts";
import { holdemButtons } from "./holdem-buttons.ts";
import { holdemSurfaces } from "./holdem-surfaces.ts";

/** 현재 차례의 액션 영역과 단축키로 누를 수 있는 버튼입니다. */
export interface RenderedActions {
  readonly element: HTMLElement;
  readonly shortcuts: Partial<Record<"f" | "c" | "r", HTMLButtonElement>>;
}

/** 베팅과 레이즈가 테스트 ID를 공유하므로 실제 액션 종류로 포커스와 용어 설명을 구분합니다. */
function configureActionButton(control: HTMLButtonElement, type: PlayerAction["type"]) {
  control.dataset.focusKey = `action-${type}`;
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
  const element = createElement("div", "holdem-actions grid grid-cols-1 gap-3 max-sm:gap-2");
  const row = createElement("div", `holdem-buttons ${holdemSurfaces.compactRow}`);
  const shortcuts: RenderedActions["shortcuts"] = {};
  const { canFold, canCheck, callAmount, canBet, canRaise, minBetTo, maxBetTo, canAllIn } = legal;
  const header = createElement(
    "div",
    "holdem-actions-header flex items-center justify-between gap-2 border-b border-line pb-1.5 text-xs",
  );
  const turn = createElement("span", "inline-flex items-center gap-1.5 font-bold text-caution");
  const dot = createElement("span", "size-1.5 rounded-full bg-caution");
  dot.setAttribute("aria-hidden", "true");
  turn.append(dot, labels.yourTurnAction);
  const amountLabel =
    callAmount > 0 ? `${labels.actions.call} ${callAmount}` : `${labels.pot} ${view.pot}`;
  header.append(turn, createElement("span", "text-ink-muted tabular-nums", amountLabel));
  element.append(header);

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
    configureActionButton(control, type);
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
      "holdem-slider block h-[44px] w-full cursor-pointer accent-ink",
    );
    slider.type = "range";
    slider.dataset.focusKey = "slider";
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
    const submitLabel = addAction("r", type, "", holdemButtons.betOrRaise, () =>
      onAction({ type, amount: slider.valueAsNumber }),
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
      `holdem-sizing ${holdemSurfaces.compactRow} max-sm:gap-1.5`,
    );

    // 앱 루트의 하위 요소 기본값인 min-w-0보다 슬라이더의 최소 조작 폭을 우선합니다.
    // https://tailwindcss.com/docs/styling-with-utility-classes#using-the-important-modifier
    const track = createElement("div", "min-w-[8rem]! max-sm:min-w-[6rem]! flex-1");
    track.append(slider);
    sizing.append(track);

    if (delta) {
      sizing.append(delta);
    }

    const potAfterCall = view.pot + callAmount;
    const presets: readonly [string, string, number][] = [
      ["half", labels.halfPot, view.currentBet + Math.round(potAfterCall / 2)],
      ["pot", labels.pot, view.currentBet + potAfterCall],
      ["max", labels.max, maxBetTo],
    ];

    const presetRow = createElement("div", `${holdemSurfaces.compactRow} max-sm:gap-1`);

    for (const [key, label, amount] of presets) {
      const focusKey = `quick-${key}`;
      const preset = button(
        focusKey,
        label,
        `${holdemButtons.base} min-h-[44px] min-w-[44px] shrink-0 rounded-lg border border-control bg-panel px-2.5 font-semibold text-ink enabled:hover:border-ink enabled:hover:bg-panel`,
        () => {
          onPreset();
          slider.value = String(Math.min(maxBetTo, Math.max(minBetTo, amount)));
          update();
        },
      );
      preset.dataset.focusKey = focusKey;
      presetRow.append(preset);
    }

    sizing.append(presetRow);
    element.append(sizing);
  }

  if (canAllIn) {
    const allIn = button("action-allin", labels.actions["all-in"], holdemButtons.allIn, () =>
      onAction({ type: "all-in" }),
    );
    configureActionButton(allIn, "all-in");
    row.append(allIn);
  }

  element.append(row);

  return { element, shortcuts };
}
