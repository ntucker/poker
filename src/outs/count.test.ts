import { describe, expect, it } from '@jest/globals';

import { dealOf, formatCards, parseCards } from '../hands/exactCards';
import { outsCount, outsOf } from './count';

/** The outs for hole cards and a board written as in a URL, such as "AhKd" and "Kh7h2c". */
function outs(hole: string, board: string) {
  const deal = dealOf(parseCards(hole), parseCards(board), [3, 4]);
  if (!deal) throw new Error(`${hole} on ${board} is not a deal`);
  return outsOf(deal);
}

/** Each group as "category: cards", best first. */
function groups(hole: string, board: string) {
  const result = outs(hole, board);
  if (result.kind !== 'drawing') throw new Error(`${hole} on ${board} is made`);
  return result.groups.map((group) => `${group.category}: ${formatCards(group.cards)}`);
}

function total(hole: string, board: string) {
  const result = outs(hole, board);
  return result.kind === 'drawing' ? outsCount(result.groups) : undefined;
}

describe('outsOf', () => {
  it('counts the flush and the aces for A♥9♥ on K♥7♥2♣', () => {
    expect(groups('Ah9h', 'Kh7h2c')).toEqual(['flush: QhJhTh8h6h5h4h3h2h', 'pair: AsAdAc']);
    expect(total('Ah9h', 'Kh7h2c')).toBe(12);
  });

  it('counts only the two nines for 9♠9♦ on K♥7♥2♣', () => {
    expect(groups('9s9d', 'Kh7h2c')).toEqual(['three-of-a-kind: 9h9c']);
    expect(outs('9s9d', 'Kh7h2c')).toMatchObject({ category: 'pair' });
  });

  it('counts aces and kings for A♠K♠ on K♦7♥2♣', () => {
    expect(groups('AsKs', 'Kd7h2c')).toEqual(['three-of-a-kind: KhKc', 'two-pair: AhAdAc']);
  });

  it('counts both overcards for K♠Q♠ on J♦7♥2♣', () => {
    expect(total('KsQs', 'Jd7h2c')).toBe(6);
  });

  it('counts no straight outs for A♠K♦ on 5♣6♦7♥8♠, where the same card makes the board’s own straight', () => {
    expect(groups('AsKd', '5c6d7h8s')).toEqual(['pair: KsAhKhAdAcKc']);
  });

  it('counts a card that completes a straight above the board’s own', () => {
    // A 9 gives the board 5 to 9 and T♠2♦ 6 to T; a 4 gives both 4 to 8.
    expect(groups('Ts2d', '5c6d7h8s')).toEqual(['straight: 9s9h9d9c', 'pair: ThTdTc']);
  });

  it('reports a made straight or flush with no outs', () => {
    expect(outs('9h8h', '7h6h5c')).toEqual({ kind: 'made', category: 'straight' });
    expect(outs('Ah9h', 'Kh7h2h')).toEqual({ kind: 'made', category: 'flush' });
  });

  it('reports no outs when no card improves the hand more than the board', () => {
    expect(groups('3s2d', 'AhKdQc')).toEqual([]);
  });

  it('holds two pair on a paired board and a full house on trips to the first-pair rule', () => {
    expect(total('3s2d', '7h7c6d')).toBe(0);
    expect(total('Ts9d', 'KhKc2d')).toBe(0);
    expect(groups('8s2d', '7h7c6d')).toEqual(['two-pair: 8h8d8c']);
    expect(total('As9d', '7h7c2d')).toBe(6);
    expect(groups('As2d', '7h7c7d')).toEqual(['full-house: AhAdAc']);
  });

  it('counts the second hole card making two pair on an unpaired board', () => {
    expect(total('QsJd', 'Qh7c2d')).toBe(5);
  });
});
