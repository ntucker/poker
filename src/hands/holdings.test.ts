import { describe, expect, it } from '@jest/globals';

import { dealsOf, handKey } from './cards';
import { HAND_OF_HOLDING, HANDS, HOLDINGS, HOLDINGS_OF_HAND } from './holdings';
import { cardOf } from './math/evaluate';

describe('holdings', () => {
  it('lists every two-card deal once', () => {
    expect(new Set(HOLDINGS.map(([a, b]) => a * 52 + b)).size).toBe(1326);
    expect(HOLDINGS.every(([a, b]) => a < b)).toBe(true);
  });

  it('gives each hand its 6, 4 or 12 holdings', () => {
    HANDS.forEach((hand, index) => expect(HOLDINGS_OF_HAND[index]).toHaveLength(dealsOf(hand)));
  });

  it('names the hand a holding makes', () => {
    const hand = (a: number, b: number) =>
      handKey(HANDS[HAND_OF_HOLDING[HOLDINGS.findIndex(([x, y]) => x === a && y === b)]!]!);
    // Evaluator ranks: 12 is the ace, 11 the king, 0 the two.
    expect(hand(cardOf(11, 0), cardOf(12, 0))).toBe('AKs');
    expect(hand(cardOf(12, 0), cardOf(11, 1))).toBe('AKo');
    expect(hand(cardOf(0, 2), cardOf(0, 3))).toBe('22');
    expect(hand(cardOf(0, 0), cardOf(5, 3))).toBe('72o');
  });
});
