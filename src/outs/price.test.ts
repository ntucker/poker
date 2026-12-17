import { describe, expect, it } from '@jest/globals';

import { amountOf, multipleNeeded, potSteps, winChanceNeeded } from './price';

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

  it('offers pots in half calls from 1 to 20, and past a higher break-even', () => {
    const steps = potSteps(10.5);
    expect([steps[0], steps[1], steps.at(-1), steps.length]).toEqual([1, 1.5, 20, 39]);
    // Two outs on the flop break even at 22.5.
    expect(potSteps(22.5).at(-1)).toBe(24.5);
    expect(potSteps(22.5)).toContain(22.5);
  });
});
