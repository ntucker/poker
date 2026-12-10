import { describe, expect, it } from '@jest/globals';

import { choose, flopSetChance } from './odds';

describe('odds', () => {
  it('counts deals', () => {
    expect(choose(52, 2)).toBe(1326);
    expect(choose(50, 3)).toBe(19600);
  });

  it('gives a pocket pair 11.8% to flop three of a kind or better', () => {
    // 2,304 of the 19,600 flops hold one of the two cards left, which is 1 in 8.5.
    expect(flopSetChance()).toBeCloseTo(2304 / 19600, 10);
  });
});
