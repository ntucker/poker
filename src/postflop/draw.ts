import type { Deal } from '../hands/exactCards';
import type { Category } from '../hands/math/evaluate';
import { outsOf, type OutGroup } from '../outs/count';
import type { NoAdvice } from './spot';

/** The hands a draw is one card short of (`GOALS.md`, goal 2). */
const DRAWN_TO: readonly Category[] = ['straight', 'flush', 'straight-flush'];

/**
 * What the player's cards say about a flop or turn bet. A draw has no pair of the player's own
 * (no pocket pair, no hole card pairing the board) and outs to a straight or a flush; all its
 * outs count. A hand with a pair of its own may already be winning, so the outs price, which
 * counts only the cards that improve it, would fold it too often: it gets no answer yet, and
 * neither does a straight or better already made, which has nothing left to draw.
 */
export function drawHeld(deal: Deal):
  | { readonly kind: 'draw'; readonly groups: readonly OutGroup[] }
  | {
      readonly kind: 'noAdvice';
      readonly why: Extract<NoAdvice, 'pairOrBetter' | 'madeHand' | 'noDraw'>;
    } {
  const [a, b] = deal.hole;
  const ownPair =
    a.rank === b.rank || deal.board.some((card) => card.rank === a.rank || card.rank === b.rank);
  if (ownPair) return { kind: 'noAdvice', why: 'pairOrBetter' };
  const outs = outsOf(deal);
  if (outs.kind === 'made') return { kind: 'noAdvice', why: 'madeHand' };
  return outs.groups.some((group) => DRAWN_TO.includes(group.category))
    ? { kind: 'draw', groups: outs.groups }
    : { kind: 'noAdvice', why: 'noDraw' };
}
