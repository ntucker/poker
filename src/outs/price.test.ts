import { describe, expect, it } from '@jest/globals';

import { amountOf, multipleNeeded, winChanceNeeded } from './price';

describe('price', () => {
  it('needs a pot of 3 calls to break even at a 25% win chance', () => {
    expect(multipleNeeded(0.25)).toBe(3);
    expect(winChanceNeeded(3)).toBe(0.25);
  });

  it('is its own inverse', () => {
    for (const chance of [0.1, 0.19, 1 / 3, 0.5]) {
      expect(winChanceNeeded(multipleNeeded(chance))).toBeCloseTo(chance, 12);
    }
  });

  it('reads an amount only when it is a number above 0', () => {
    expect(amountOf('150')).toBe(150);
    expect(amountOf('2.5')).toBe(2.5);
    expect(amountOf('1.')).toBe(1);
    expect([
      amountOf(''),
      amountOf('0'),
      amountOf('-5'),
      amountOf('abc'),
      amountOf(undefined),
    ]).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });
});
