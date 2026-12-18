import type { Wording } from '../../decision/decision';
import { ACTION_LABEL } from '../../decision/ui/actionLabel';
import type { Category } from '../../hands/math/evaluate';
import { POT_MEANS, potFlipWords, potRowWords } from '../../price/ui/words';
import type { OutGroup } from '../count';
import type { DrawFactId, DrawFactors, DrawInput } from '../decide';

/** Each hand category as a player says it. */
export const CATEGORY_NAME: Record<Category, string> = {
  'high-card': 'high card',
  pair: 'a pair',
  'two-pair': 'two pair',
  'three-of-a-kind': 'three of a kind',
  straight: 'a straight',
  flush: 'a flush',
  'full-house': 'a full house',
  'four-of-a-kind': 'four of a kind',
  'straight-flush': 'a straight flush',
};

/** "9 for a flush, 3 for a pair": how many outs make each hand. */
export function groupsWords(groups: readonly OutGroup[]): string {
  return groups
    .map((group) => `${group.cards.length} for ${CATEGORY_NAME[group.category]}`)
    .join(', ');
}

/**
 * My hand's words, for the deal's groups of outs. The player entered the price, so the lines
 * name the pots, in tenths, where the answer changes; the exact break-even sits behind the info
 * button.
 */
export function handWording(
  groups: readonly OutGroup[],
): Wording<DrawInput, DrawFactors, DrawFactId> {
  return {
    verdict(decision) {
      return ACTION_LABEL[decision.verdict.action];
    },
    factors: {
      potMultiple: {
        row: (result) => potRowWords(result.value),
        flip: (_result, flip) => potFlipWords(flip.verdict.action, flip.value),
      },
      winningOuts: {
        row: (result) => `If all ${result.value} outs win`,
        flip: (_result, flip) =>
          `${ACTION_LABEL[flip.verdict.action]} if only the ` +
          `${groupsWords(groupsUpTo(groups, flip.value))} win`,
      },
    },
    detail(decision) {
      return `Breaks even at ${decision.detail.needed.toFixed(2)}× for the next card only. ${POT_MEANS}`;
    },
  };
}

/** The best groups that hold `outs` outs between them. */
function groupsUpTo(groups: readonly OutGroup[], outs: number): readonly OutGroup[] {
  let total = 0;
  return groups.filter((group) => (total += group.cards.length) <= outs);
}
