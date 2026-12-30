import type { Suit } from "../constants/cards.ts";
import type { Card } from "../types/card.ts";
import type { HandVisualTier } from "./classify-hand-tier.ts";
import { formatCardCode } from "./format-card-code.ts";

const suitPaths = {
  hearts: "M12 22C9 19 1 13 1 7.5A5.8 5.8 0 0 1 12 5A5.8 5.8 0 0 1 23 7.5C23 13 15 19 12 22Z",
  diamonds: "M12 0 21 12 12 24 3 12Z",
  spades:
    "M12 1C9 4 1 10 1 15A5.5 5.5 0 0 0 11 18Q11 21 8 23H16Q13 21 13 18A5.5 5.5 0 0 0 23 15C23 10 15 4 12 1Z",
  clubs:
    "M9 11A5.5 5.5 0 1 1 15 11A5.5 5.5 0 1 1 13 18Q13 21 16 23H8Q11 21 11 18A5.5 5.5 0 1 1 9 11Z",
} satisfies Record<Suit, string>;

const cardShellClasses = "holdem-card aspect-5/7 rounded-md leading-[1.1] font-bold";
const cardClasses = `${cardShellClasses} flex flex-col items-center justify-center border`;
const revealedCardClasses = `${cardShellClasses} holdem-card--reveal relative block [perspective:480px]`;
const cardBackClasses = [
  "border-white",
  "dark:border-[#f4f5f7]",
  "[--card-back:#22252d]",
  "dark:[--card-back:#2c303a]",
  "bg-(--card-back)",
  "bg-[repeating-linear-gradient(45deg,rgb(255_255_255/16%)_0_1px,transparent_1px_5px)]",
  "shadow-card",
  "inset-ring-2",
  "inset-ring-(--card-back)",
  "outline",
  "-outline-offset-4",
  "outline-white/50",
];
const compactCard =
  "holdem-card--compact w-9 text-base max-sm:w-[clamp(1.75rem,8vw,2.25rem)] max-sm:text-xs";
const fullCard = [
  "w-full text-[clamp(1.125rem,5vw,1.875rem)]",
  "in-[.holdem-player]:w-[clamp(3.125rem,5vw,4.5rem)] in-[.holdem-player]:text-[clamp(1.25rem,2.25vw,1.875rem)]",
  "max-sm:in-[.holdem-player]:w-14.5 max-sm:in-[.holdem-player]:text-2xl",
].join(" ");
const fullFan = { left: "-rotate-[3deg]", right: "rotate-[3deg]" };
const compactFan = { left: "-rotate-[5deg]", right: "rotate-[5deg]" };
const showdownStyles = {
  up: {
    position: ["holdem-card--showdown-up", "-translate-y-1"],
    push: "motion-safe:animate-[holdem-showdown-push-up_var(--duration-slow)_var(--ease-out)]",
    pushAndLift:
      "motion-safe:animate-[holdem-winner-lift_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both,holdem-showdown-push-up_var(--duration-slow)_var(--ease-out)]",
    pushAndDim:
      "motion-safe:animate-[holdem-showdown-push-up_var(--duration-slow)_var(--ease-out),holdem-loser-dim_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
  },
  down: {
    position: ["holdem-card--showdown-down", "translate-y-1"],
    push: "motion-safe:animate-[holdem-showdown-push-down_var(--duration-slow)_var(--ease-out)]",
    pushAndLift:
      "motion-safe:animate-[holdem-winner-lift_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both,holdem-showdown-push-down_var(--duration-slow)_var(--ease-out)]",
    pushAndDim:
      "motion-safe:animate-[holdem-showdown-push-down_var(--duration-slow)_var(--ease-out),holdem-loser-dim_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
  },
};

/** 승리 테두리와 그림자를 표시할 수 있는 카드 앞면을 반환합니다. */
function createRevealFront(wrapper: HTMLElement, isWinner: boolean) {
  const flip = document.createElement("span");
  flip.className =
    "holdem-card-flip relative block size-full rounded-[inherit] [transform-style:preserve-3d] motion-safe:animate-[holdem-card-flip_var(--reveal-duration,var(--duration-slow))_var(--ease-out)_var(--reveal-delay,0ms)_both]";

  const front = document.createElement("span");
  front.className =
    "holdem-card-front absolute inset-0 flex flex-col items-center justify-center rounded-[inherit] border [backface-visibility:hidden]";

  const back = document.createElement("span");
  back.className =
    "holdem-card-back absolute inset-0 rounded-[inherit] border [backface-visibility:hidden] [transform:rotateY(180deg)] motion-reduce:hidden";
  back.classList.add(...cardBackClasses);
  back.setAttribute("aria-hidden", "true");

  if (isWinner) {
    wrapper.classList.add(
      "motion-safe:animate-[holdem-reveal-lift_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    );
    front.classList.add(
      "motion-safe:animate-[holdem-reveal-ring_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    );
  }

  flip.append(front, back);
  wrapper.append(flip);

  return front;
}

/** 카드 한 장의 표시 모드입니다. */
type CardPresentation = "deal" | "reveal" | "hint";

/** 카드의 크기와 표시 방식, 승리 강조를 지정합니다. */
export interface CreateCardElementOptions {
  /** 승리 강조가 힌트보다 우선합니다. */
  readonly isWinner?: boolean;
  readonly isCompact?: boolean;
  /** 일반 표시 외에 진입·뒤집기·힌트 중 하나만 선택합니다. */
  readonly presentation?: CardPresentation;
  /** 홀 카드 두 장을 부채꼴로 기울일 방향입니다. */
  readonly fanAngle?: "left" | "right";
  /** 쇼다운에서 테이블 중앙 쪽으로 내미는 방향입니다. */
  readonly showdownPush?: "up" | "down";
  /** 쇼다운에서 패배한 카드의 채도와 투명도를 낮춥니다. */
  readonly isLosingShowdown?: boolean;
  /** 힌트 강조 카드의 족보 시각 티어입니다. */
  readonly hintTier?: HandVisualTier;
}

/**
 * 카드 한 장을 나타내는 요소를 만듭니다.
 *
 * @param card - `null`이면 표시 모드와 관계없이 앞면 정보가 없는 뒷면만 표시합니다.
 */
export function createCardElement(
  card: Card | null,
  options: CreateCardElementOptions = {},
): HTMLElement {
  const isRevealed = card !== null && options.presentation === "reveal";
  const isWinner = card !== null && options.isWinner === true;
  const isLosingShowdown = card !== null && options.isLosingShowdown === true && !isWinner;
  const element = document.createElement("span");
  const size = options.isCompact ? compactCard : fullCard;
  element.className = `${isRevealed ? revealedCardClasses : cardClasses} ${size}`;
  element.setAttribute("role", "img");
  element.lang = "en";

  if (options.showdownPush !== undefined) {
    const style = showdownStyles[options.showdownPush];
    element.classList.add("rotate-0", ...style.position);

    // 전진과 정산 효과가 서로 덮어쓰지 않도록 하나의 애니메이션 클래스로 묶습니다.
    if (!isRevealed) {
      element.classList.add(
        isWinner ? style.pushAndLift : isLosingShowdown ? style.pushAndDim : style.push,
      );
    } else if (options.isCompact) {
      element.classList.add("scale-[1.06]");
    }
  } else if (options.presentation === "deal" && !isLosingShowdown) {
    element.classList.add(
      "holdem-card--dealt",
      isWinner
        ? "motion-safe:[animation:holdem-card-deal_var(--duration-slow)_var(--ease-out)_var(--deal-delay,0ms)_both,holdem-winner-lift_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]"
        : "motion-safe:animate-[holdem-card-deal_var(--duration-slow)_var(--ease-out)_var(--deal-delay,0ms)_both]",
    );
  } else if (isWinner && !isRevealed) {
    element.classList.add(
      "motion-safe:animate-[holdem-winner-lift_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
    );
  }

  if (options.fanAngle !== undefined && options.showdownPush === undefined) {
    const fan = options.isCompact ? compactFan : fullFan;
    element.classList.add("origin-bottom", fan[options.fanAngle]);
  }

  if (isLosingShowdown) {
    element.classList.add(
      "holdem-card--loser",
      "motion-reduce:opacity-55",
      "motion-reduce:grayscale-[45%]",
    );

    if (isRevealed || options.showdownPush === undefined) {
      element.classList.add(
        "motion-safe:animate-[holdem-loser-dim_var(--duration-slow)_var(--ease-out)_var(--settle-delay,0ms)_both]",
      );
    }
  }

  if (card === null) {
    element.classList.add("holdem-card--back", ...cardBackClasses);
    element.setAttribute("aria-label", "Face down");

    return element;
  }

  const face = isRevealed ? createRevealFront(element, isWinner) : element;
  const rank = formatCardCode(card).slice(0, -1);
  face.textContent = rank;
  element.setAttribute("aria-label", `${rank} of ${card.suit}`);
  face.classList.add("bg-white", "dark:bg-[#f4f5f7]", "shadow-card");

  if (isWinner) {
    element.classList.add("holdem-card--winner");
    if (options.showdownPush === undefined) {
      element.classList.add("-translate-y-[6px]");
    }
    face.classList.add("border-positive", "ring-2", "ring-positive");
  } else if (options.presentation === "hint") {
    face.classList.add("holdem-card--hinted", "ring-2");
    if (options.hintTier === 3) {
      face.classList.add("border-positive", "ring-positive", "-translate-y-[4px]");
    } else {
      face.classList.add("border-caution", "ring-caution", "-translate-y-[3px]");
    }
  } else {
    face.classList.add("border-[#14171f]/16");
  }

  const isRed = card.suit === "hearts" || card.suit === "diamonds";

  if (isRed) {
    element.classList.add("holdem-card--red");
  }

  face.classList.add(isRed ? "text-suit-red" : "text-[#14171f]");

  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("class", "size-[1em] overflow-visible");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", suitPaths[card.suit]);
  path.setAttribute("fill", "currentColor");
  icon.append(path);
  face.append(icon);

  return element;
}
