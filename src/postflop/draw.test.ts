import { describe, expect, it } from '@jest/globals';

import { dealOf, parseCards } from '../hands/exactCards';
import { drawHeld } from './draw';

const held = (hole: string, board: string) =>
  drawHeld(dealOf(parseCards(hole), parseCards(board), [3, 4])!);

describe('the hand facing a flop or turn bet', () => {
  it('is a draw with no pair of its own and outs to a straight or a flush, all outs counted', () => {
    const aceNine = held('Ah9h', 'Kh7h2c');
    expect(aceNine.kind === 'draw' && aceNine.groups.map((group) => group.cards.length)).toEqual([
      9, 3,
    ]);
    expect(held('9s8d', 'Jc7h2d4s')).toMatchObject({ kind: 'draw' }); // a gutshot
    expect(held('9h8h', 'Kh7h2c7d')).toMatchObject({ kind: 'draw' }); // the board's pair only
  });

  it('gets no answer with a pair of its own or better', () => {
    expect(held('AhKh', 'Ks7h2h4c')).toEqual({ kind: 'noAdvice', why: 'pairOrBetter' });
    expect(held('AsKs', 'Kh7h2c')).toEqual({ kind: 'noAdvice', why: 'pairOrBetter' });
    expect(held('5h5d', 'Kh7h2h')).toEqual({ kind: 'noAdvice', why: 'pairOrBetter' });
  });

  it('gets no answer with a straight or better already made and no pair', () => {
    expect(held('9h8d', 'Tc7h6s')).toEqual({ kind: 'noAdvice', why: 'madeHand' });
    expect(held('AhKh', 'Qh7h2h')).toEqual({ kind: 'noAdvice', why: 'madeHand' });
  });

  it('gets no answer without a straight or flush to draw to', () => {
    expect(held('AhQd', 'Kc7s2h')).toEqual({ kind: 'noAdvice', why: 'noDraw' });
  });
});
