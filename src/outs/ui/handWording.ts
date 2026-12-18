import type { Wording } from '../../decision/decision';
import { ACTION_LABEL } from '../../decision/ui/actionLabel';
import type { Category } from '../../hands/math/evaluate';
import { POT_MEANS, potFlipWords, potWords } from '../../price/ui/words';
import type { OutGroup } from '../count';
import type { DrawFactId, DrawFactors, DrawInput } from '../decide';
import type { CardsSeen } from '../draws';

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
      cardsSeen: {
        row: (result) => CARDS_SEEN_WORDS[result.value],
        flip: (_result, flip) => `${ACTION_LABEL[flip.verdict.action]} ${IF_BOTH_CARDS}`,
      },
      potMultiple: potWords(),
      winningOuts: {
        row: (result) => `If all ${result.value} outs win`,
        flip: (_result, flip) =>
          `${ACTION_LABEL[flip.verdict.action]} if only the ` +
          `${groupsWords(groupsUpTo(groups, flip.value))} win`,
      },
    },
    detail(decision) {
      const { needed, cards } = decision.detail;
      return `Breaks even at ${needed.toFixed(2)}× ${cards === 2 ? 'with both cards to come' : 'for the next card only'}. ${POT_MEANS}`;
    },
  };
}

/** What an outs answer assumes, each a condition of its verdict. */
export interface Conditions {
  /** The hand needs to improve to win: true at a table, where it may already be winning. */
  readonly improve?: boolean;
  /** The outs win once they come. */
  readonly cardsWin?: boolean;
  /** No one still to act after the player raises before the next card. */
  readonly behind?: boolean;
}

/**
 * The conditions as one clause, "If you need to improve, and these cards win", or with `lead`
 * "if" for the middle of a sentence; `undefined` when there are none.
 */
export function conditionWords(
  { improve, cardsWin, behind }: Conditions,
  lead: 'If' | 'if' = 'If',
): string | undefined {
  const clauses = [
    improve && 'you need to improve',
    cardsWin && 'these cards win',
    behind && 'no one behind you raises',
  ].filter((clause) => typeof clause === 'string');
  if (clauses.length === 0) return undefined;
  const last = clauses.pop()!;
  return `${lead} ${clauses.length > 0 ? `${clauses.join(', ')}, and ${last}` : last}`;
}

/** When a call sees both cards to come, as the lines that depend on it say. */
const IF_BOTH_CARDS = 'if you see both cards: your call is all-in, or no one else can bet again';

/** The pot where a call that sees both cards starts to pay, said before the pot is set. */
export function bothCardsWords(multiple: number): string {
  return `${potFlipWords('call', multiple)} ${IF_BOTH_CARDS}`;
}

/** The cards a call sees, as a row reads. */
const CARDS_SEEN_WORDS: Record<CardsSeen, string> = {
  1: 'The next card only',
  2: 'Both cards to come',
};

/** The best groups that hold `outs` outs between them. */
function groupsUpTo(groups: readonly OutGroup[], outs: number): readonly OutGroup[] {
  let total = 0;
  return groups.filter((group) => (total += group.cards.length) <= outs);
}
