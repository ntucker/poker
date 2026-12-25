import { describe, expect, it } from '@jest/globals';

import { multipleNeeded, potOf, potSteps, settledPot, upToPotStep, winChanceNeeded } from './price';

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

  it('reads a pot only from 1 call to MAX_POT', () => {
    expect(potOf('100')).toBe(100);
    expect(potOf('2.5')).toBe(2.5);
    expect(potOf('1.')).toBe(1);
    expect([
      potOf(''),
      potOf('0'),
      potOf('0.5'),
      potOf('-5'),
      potOf('abc'),
      potOf('1e308'),
      potOf('Infinity'),
      potOf(undefined),
    ]).toEqual(Array(8).fill(undefined));
  });

  it('offers pots in half calls from 1 to 20, and past a higher break-even', () => {
    const steps = potSteps(10.5);
    expect([steps[0], steps[1], steps.at(-1), steps.length]).toEqual([1, 1.5, 20, 39]);
    // Two outs on the flop break even at 22.5.
    expect(potSteps(22.5).at(-1)).toBe(24.5);
    expect(potSteps(22.5)).toContain(22.5);
    expect(potSteps(99).at(-1)).toBe(100);
  });

  it('rounds a pot up to the next slider step, but not a step with float error', () => {
    expect(upToPotStep(1.2)).toBe(1.5);
    expect(upToPotStep(3 + 4e-10)).toBe(3);
  });

  it('settles the pot at an end of a range only where every break-even is on one side', () => {
    const small = { low: 3 };
    const big = { low: 1, high: 3 };
    expect(settledPot(small, [2.9, 1.2])).toBe(3);
    expect(settledPot(small, [3])).toBe(3); // a pot equal to the break-even calls
    expect(settledPot(small, [4.2])).toBeUndefined();
    expect(settledPot(big, [10.75, 5.07])).toBe(3);
    expect(settledPot(big, [3])).toBeUndefined(); // at 3 it calls, below it folds
    expect(settledPot(big, [4.2, 1.86])).toBeUndefined();
  });
});
