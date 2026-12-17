import { describe, expect, it } from '@jest/globals';

import {
  DRAWS,
  TURN_UNSEEN,
  allInExact,
  allInShown,
  drawOf,
  oneShortMultiple,
  unseenWith,
  upToTenth,
  shownMultiple,
} from './draws';

const outs = DRAWS.map((draw) => draw.outs);

describe('draws', () => {
  it('lists the six draws by outs', () => {
    expect(outs).toEqual([4, 6, 8, 9, 12, 15]);
    expect(drawOf('flush')).toEqual({ id: 'flush', outs: 9 });
    expect(drawOf('nope')).toBeUndefined();
    expect(drawOf(undefined)).toBeUndefined();
  });

  it('shows the same multiples on the flop and the turn', () => {
    expect(outs.map((n) => shownMultiple(n))).toEqual([11, 7, 5, 4, 3, 2]);
    expect(outs.map((n) => shownMultiple(n, TURN_UNSEEN))).toEqual([11, 7, 5, 4, 3, 2]);
  });

  it('takes one off when one more bet comes after the hit', () => {
    expect(outs.map(oneShortMultiple)).toEqual([10, 6, 4, 3, 2, 1]);
  });

  it('prices an all-in on the flop over both cards to come', () => {
    expect(outs.map((n) => Number(allInExact(n).toFixed(2)))).toEqual([
      5.07, 3.14, 2.18, 1.86, 1.22, 0.85,
    ]);
    expect(outs.map(allInShown)).toEqual([5, 3, 2, 1.9, 1.3, 'any']);
  });

  it('counts the unseen cards from the board', () => {
    expect([unseenWith(3), unseenWith(4)]).toEqual([47, TURN_UNSEEN]);
  });

  it('rounds up to the tenth, leaving an exact tenth as it is', () => {
    expect(upToTenth(35 / 12)).toBe(3);
    expect(upToTenth(37 / 9)).toBe(4.2);
    expect(upToTenth(3)).toBe(3);
  });
});
