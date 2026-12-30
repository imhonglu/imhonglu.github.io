// cspell:words preflop
import { HAND_CATEGORY_SCORE } from "../../constants/holdem.ts";
import type { HandCategory } from "../../types/hand-rank.ts";
import type { HoldemLabels, HoldemLocale } from "./holdem-label-types.ts";

const controls = {
  seats: { 2: "2P", 4: "4P", 6: "6P" },
  dealer: "D",
  smallBlind: "SB",
  bigBlind: "BB",
  addChipsPrefix: "+",
  halfPot: "1/2",
  max: "Max",
};

/** 규칙 가이드와 용어 사전에서 함께 쓰는 콜 설명입니다. */
export const CALL_SUMMARY = {
  en: "Match the current bet, or put in all remaining chips if short, to stay in the hand.",
  ko: "현재 최고 베팅액에 맞추거나 남은 칩을 모두 걸어 이번 판을 이어갑니다.",
} satisfies Record<HoldemLocale, string>;

/** 공통 조작 문구와 용어 사전을 제외한 언어별 테이블 문구입니다. */
export type HoldemLabelCopy = Omit<HoldemLabels, "terms" | keyof typeof controls>;

/** 언어별 문구에 공통 조작 문구와 족보 순위를 포함한 용어 사전을 더합니다. */
export function buildHoldemTerms(copy: HoldemLabelCopy): HoldemLabels {
  const { streets, actions, hint, categories, rules } = copy;
  const totalCategories = Object.keys(HAND_CATEGORY_SCORE).length;
  const isKorean = copy.locale === "ko";
  const shape = isKorean ? "프리플롭 시작 패" : "Preflop hand";
  const action = isKorean ? "액션" : "Action";
  const table = isKorean ? "테이블" : "Table";
  const position = isKorean ? "자리" : "Position";
  const tracker = isKorean ? "트래커" : "Tracker";

  function term(title: string, badge: string, en: string, ko: string) {
    return { title, badge, summary: isKorean ? ko : en };
  }

  /** 가장 강한 패를 1위로 표시한 족보 항목을 반환합니다. */
  function hand(category: HandCategory) {
    const rank = totalCategories - HAND_CATEGORY_SCORE[category];
    let badge = `${isKorean ? "족보" : "Rank"} ${rank}/${totalCategories}`;

    if (rank === 1) {
      badge += isKorean ? " (최강)" : " (Best)";
    } else if (rank === totalCategories) {
      badge += isKorean ? " (최하위)" : " (Lowest)";
    }

    return { title: categories[category], badge, summary: rules.handDescriptions[category] };
  }

  const terms = {
    "street:preflop": term(
      streets.preflop,
      isKorean ? "진행 1/4" : "Street 1/4",
      "Each player gets 2 private cards and betting begins before any shared cards appear.",
      "각자 자기만 볼 수 있는 카드 2장을 받고 공용 카드가 나오기 전에 첫 베팅을 합니다.",
    ),
    "street:flop": term(
      streets.flop,
      isKorean ? "진행 2/4" : "Street 2/4",
      "The first 3 shared cards are dealt face up on the table before the next round of betting.",
      "테이블에 처음으로 공용 카드 3장을 펼치고 두 번째 베팅을 합니다.",
    ),
    "street:turn": term(
      streets.turn,
      isKorean ? "진행 3/4" : "Street 3/4",
      "The fourth shared card appears, followed by another round of betting.",
      "네 번째 공용 카드를 공개하고 세 번째 베팅을 합니다.",
    ),
    "street:river": term(
      streets.river,
      isKorean ? "진행 4/4" : "Street 4/4",
      "The fifth and last shared card appears before the final round of betting.",
      "다섯 번째이자 마지막 공용 카드를 공개하고 마지막 베팅을 합니다.",
    ),
    "street:showdown": term(
      streets.showdown,
      isKorean ? "최종 공개" : "Final",
      "After betting ends, the remaining players reveal their cards and compare their best 5-card hands.",
      "베팅이 끝나면 남은 플레이어들이 각자 카드를 공개하고 가장 강한 5장 조합을 비교합니다.",
    ),
    "category:royal-flush": hand("royal-flush"),
    "category:straight-flush": hand("straight-flush"),
    "category:four-of-a-kind": hand("four-of-a-kind"),
    "category:full-house": hand("full-house"),
    "category:flush": hand("flush"),
    "category:straight": hand("straight"),
    "category:three-of-a-kind": hand("three-of-a-kind"),
    "category:two-pair": hand("two-pair"),
    "category:one-pair": hand("one-pair"),
    "category:high-card": hand("high-card"),
    "shape:pocket-pair": term(
      hint.preflopShapes["pocket-pair"],
      shape,
      "Your 2 cards already form a pair, so one more of that rank makes three of a kind.",
      "처음 받은 2장의 숫자가 같아서 같은 숫자가 한 장 더 나오면 트리플이 됩니다.",
    ),
    "shape:suited-connector": term(
      hint.preflopShapes["suited-connector"],
      shape,
      "Two consecutive cards of the same suit give you a start on both a straight and a flush.",
      "처음 받은 2장의 무늬가 같고 숫자가 이어져 스트레이트와 플러시를 모두 노릴 수 있습니다.",
    ),
    "shape:suited": term(
      hint.preflopShapes.suited,
      shape,
      "Your 2 cards share a suit, so 3 more cards of that suit make a flush.",
      "처음 받은 2장의 무늬가 같아서 같은 무늬가 3장 더 나오면 플러시가 됩니다.",
    ),
    "shape:connector": term(
      hint.preflopShapes.connector,
      shape,
      "Your 2 cards have consecutive ranks, so 3 more cards in sequence can make a straight.",
      "처음 받은 2장의 숫자가 연속이라 3장을 더 이어 스트레이트를 만들 수 있습니다.",
    ),
    "shape:high-card": term(
      hint.preflopShapes["high-card"],
      shape,
      "Your cards differ in suit and have a gap in rank, but matching either rank makes a pair.",
      "두 카드의 무늬가 다르고 숫자도 이어지지 않지만 하나라도 공용 카드와 숫자가 같으면 원 페어가 됩니다.",
    ),
    "action:fold": term(
      actions.fold,
      action,
      "Give up this hand and leave any chips you already bet in the pot.",
      "이미 건 칩은 팟에 남겨 두고 이번 판을 포기합니다.",
    ),
    "action:check": term(
      actions.check,
      action,
      "Pass the turn without adding chips when you owe nothing to stay in the hand.",
      "더 내야 할 칩이 없을 때 칩을 걸지 않고 차례를 넘깁니다.",
    ),
    "action:call": term(actions.call, action, CALL_SUMMARY.en, CALL_SUMMARY.ko),
    "action:bet": term(
      actions.bet,
      action,
      "Be the first to put chips in the pot this betting round.",
      "이번 베팅 라운드에서 가장 먼저 칩을 겁니다.",
    ),
    "action:raise": term(
      actions.raise,
      action,
      "Bet more than the current bet to increase the amount others need to call.",
      "현재 최고 베팅액보다 더 많이 걸어 콜에 필요한 금액을 높입니다.",
    ),
    "action:all-in": term(
      actions["all-in"],
      action,
      "Put in all your chips to stay in the hand, even if you cannot match the full bet.",
      "남은 칩을 모두 걸고 내가 건 금액까지 모인 팟을 놓고 끝까지 겨룹니다.",
    ),
    "table:pot": term(
      copy.pot,
      table,
      "All the chips players have bet this hand go into the pot for the winner or winners.",
      "이번 판에 모두가 건 칩을 모아 둔 것으로, 이긴 사람이 가져가거나 동점이면 나눠 갖습니다.",
    ),
    "table:main-pot": term(
      copy.mainPot,
      table,
      "The main pot is the part every player still in the hand can win, including anyone all-in.",
      "올인한 사람을 포함해 이번 판을 포기하지 않은 누구나 딸 수 있는 팟입니다.",
    ),
    "table:side-pot": term(
      copy.sidePot,
      table,
      "After someone goes all-in, extra bets go into a separate pot that only those who contribute can win.",
      "누군가 올인한 금액을 넘어선 베팅은 따로 모아 그 금액을 건 사람끼리만 겨룹니다.",
    ),
    "table:blinds": term(
      copy.blinds,
      table,
      "The small blind (SB) and big blind (BB) are required bets that start the pot each hand.",
      "매 판이 시작될 때 스몰 블라인드(SB)와 빅 블라인드(BB) 두 자리가 의무로 거는 칩입니다.",
    ),
    "table:dealer": term(
      isKorean ? "딜러 버튼 (D)" : "Dealer button (D)",
      position,
      "The button marks the dealer, who acts last in each betting round from the flop onward.",
      "D 버튼이 있는 딜러 자리는 플롭부터 각 베팅 라운드에서 마지막으로 행동합니다.",
    ),
    "table:small-blind": term(
      isKorean ? "스몰 블라인드 (SB)" : "Small blind (SB)",
      position,
      "The SB puts in the smaller forced bet, usually half the big blind, before the cards are dealt.",
      "SB 자리는 카드를 받기 전에 보통 빅 블라인드의 절반을 의무로 겁니다.",
    ),
    "table:big-blind": term(
      isKorean ? "빅 블라인드 (BB)" : "Big blind (BB)",
      position,
      "The BB puts in the larger forced bet, setting the amount to call before the flop.",
      "BB 자리는 더 큰 의무 베팅을 하며 이 금액이 플롭 전 첫 콜의 기준이 됩니다.",
    ),
    "table:outs": term(
      isKorean ? hint.outsLabel : "Outs",
      tracker,
      "Outs are unseen cards that would raise your hand's rank, like a fifth heart for a flush.",
      "나오면 내 족보가 더 강해지는 미공개 카드입니다. 하트가 4장이라면 플러시를 완성할 하트가 아웃입니다.",
    ),
    "table:unseen": term(
      isKorean ? "미공개 카드" : "Unseen cards",
      tracker,
      "Cards other than your 2 hole cards and the shared board cards, used to calculate draw odds.",
      "내 카드 2장과 공용 카드를 제외한 나머지 카드 장수로, 드로우 확률 계산의 기준이 됩니다.",
    ),
    "table:remaining-suits": term(
      hint.remainingSuitsLabel,
      tracker,
      "Cards left in each suit outside your 2 hole cards and the shared board. Useful for gauging flush draws.",
      "내 카드 2장과 공용 카드를 제외한 나머지 카드의 무늬별 장수입니다. 플러시 가능성을 가늠할 때 참고합니다.",
    ),
  } satisfies HoldemLabels["terms"];

  return { ...controls, ...copy, terms };
}
