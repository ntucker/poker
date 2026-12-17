import { DECK, rankValue, type Card } from '../hands/cards';
import { holds, type Deal } from '../hands/exactCards';
import {
  CATEGORIES,
  cardNumber,
  categoryLevel,
  categoryOf,
  evaluate,
  type Category,
} from '../hands/math/evaluate';

/** The outs that make one hand category, such as the nine hearts that make a flush. */
export interface OutGroup {
  readonly category: Category;
  readonly cards: readonly Card[];
}

/**
 * What the next card can do for a deal. A straight or better is `made`: it has nothing to draw
 * to. Otherwise `drawing` names the hand the player holds now and groups the outs by the
 * category each makes, best first; no groups means no card improves the hand.
 */
export type Outs =
  | { readonly kind: 'made'; readonly category: Category }
  | { readonly kind: 'drawing'; readonly category: Category; readonly groups: readonly OutGroup[] };

/** From here up a hand is made: the outs screens show it and price no draw. */
const MADE = CATEGORIES.indexOf('straight');

/** What pairing a hole card makes on a board that is the player's whole hand. */
const FIRST_PAIR_MAKES: Partial<Record<Category, Category>> = {
  'high-card': 'pair',
  pair: 'two-pair',
  'three-of-a-kind': 'full-house',
};

/**
 * The unseen cards that improve the player's hand, by the category each makes. A card is an out
 * when it lifts the player's hand by more categories than it lifts the board's own cards, so a
 * card that pairs the board, which every player shares, is not. Two refinements:
 * - A card that gives the player their first pair of their own (a pair, two pair on a paired
 *   board, a full house on trips) counts when it pairs a hole card above every board card.
 * - A card that lifts both by the same amount still counts when it completes a straight or
 *   better that beats the one the board makes alone, as a 9 does for T♠2♦ on 5♣6♦7♥8♠. Four
 *   of a kind is left out: both are the same four, and a kicker is not an improvement.
 * Outs improve the hand; they don't promise to win the pot.
 */
export function outsOf({ hole, board }: Deal): Outs {
  const seen = [...hole, ...board];
  const now = evaluate(numbers(seen));
  if (categoryLevel(now) >= MADE) return { kind: 'made', category: categoryOf(now) };
  const boardNow = evaluate(numbers(board));
  const topOfBoard = Math.max(...board.map((card) => rankValue(card.rank)));
  // While the board's cards are the player's whole hand, pairing a hole card makes this.
  const ownPairMakes =
    categoryLevel(now) === categoryLevel(boardNow) ? FIRST_PAIR_MAKES[categoryOf(now)] : 'pair';
  const byCategory = new Map<Category, Card[]>();
  for (const card of DECK) {
    if (holds(seen, card)) continue;
    const mine = evaluate(numbers([...seen, card]));
    const gain = categoryLevel(mine) - categoryLevel(now);
    if (gain <= 0) continue;
    const boards = evaluate(numbers([...board, card]));
    const boardGain = categoryLevel(boards) - categoryLevel(boardNow);
    const category = categoryOf(mine);
    const out =
      category === ownPairMakes
        ? hole.some((h) => h.rank === card.rank) && rankValue(card.rank) > topOfBoard
        : gain > boardGain ||
          (gain === boardGain &&
            categoryLevel(mine) >= MADE &&
            category !== 'four-of-a-kind' &&
            mine > boards);
    if (!out) continue;
    const group = byCategory.get(category);
    if (group) group.push(card);
    else byCategory.set(category, [card]);
  }
  const groups = [...byCategory]
    .map(([category, cards]) => ({ category, cards }))
    .sort((a, b) => CATEGORIES.indexOf(b.category) - CATEGORIES.indexOf(a.category));
  return { kind: 'drawing', category: categoryOf(now), groups };
}

/** How many outs a deal has in all. */
export function outsCount(groups: readonly OutGroup[]): number {
  return groups.reduce((sum, group) => sum + group.cards.length, 0);
}

/** The outs with only the best group winning, then the next added, and so on: 9, 12. */
export function winningSteps(groups: readonly OutGroup[]): readonly number[] {
  let total = 0;
  return groups.map((group) => (total += group.cards.length));
}

function numbers(cards: readonly Card[]): number[] {
  return cards.map(cardNumber);
}
