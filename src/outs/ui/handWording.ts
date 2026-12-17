import type { Wording } from '../../decision/decision';
import { ACTION_LABEL } from '../../decision/ui/actionLabel';
import type { Category } from '../../hands/math/evaluate';
import type { OutGroup } from '../count';
import type { DrawInput } from '../decide';
import { FLOP_UNSEEN } from '../draws';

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

/** A pot multiple as typed: whole numbers bare, others to one decimal. */
export function multipleText(multiple: number): string {
  return Number.isInteger(multiple) ? String(multiple) : multiple.toFixed(1);
}

/**
 * The smallest pot, in tenths of a call, that calls: the exact break-even rounded up, so the
 * words never promise a call the exact rule folds.
 */
export function callsFrom(needed: number): number {
  return Math.ceil(needed * 10 - 1e-9) / 10;
}

/**
 * My hand's words, for a street: `unseen` is the cards the next card comes from. The player
 * entered the price, so the lines name the pots, in tenths, where the answer changes; the exact
 * break-even sits behind the info button.
 */
export function handWording(unseen: number): Wording<DrawInput> {
  return {
    verdict(decision) {
      return ACTION_LABEL[decision.verdict.action];
    },
    factor(result) {
      return `Pot ${multipleText(result.value as number)}× your call`;
    },
    flip(_result, flip) {
      const pot = multipleText(flip.value as number);
      return flip.verdict.action === 'call'
        ? `Call when the pot is ${pot}× your call or more`
        : `Fold when the pot is ${pot}× your call or less`;
    },
    detail(decision) {
      const id = unseen === FLOP_UNSEEN ? 'flopNeeded' : 'turnNeeded';
      const needed = decision.detail.find((fact) => fact.id === id)!.value;
      return (
        `Breaks even at ${needed.toFixed(2)}× for the next card only, from ${unseen} unseen ` +
        'cards. The pot is everything you can win: the middle plus every bet this round, ' +
        'before your call. Players still to act after you are not counted.'
      );
    },
  };
}
