import { describe, expect, it } from '@jest/globals';

import { policyOf, type Habits } from './policy';

const habits = (facingBet: readonly number[]): Habits => ({
  first: [1, 0],
  facingCheck: [1, 0],
  facingBet: facingBet as unknown as Habits['facingBet'],
  facingRaise: [0, 1],
});

describe('policyOf', () => {
  it('accepts chances from 0 to 1 that add to 1', () => {
    expect(() => policyOf(() => habits([0.2, 0.5, 0.3]))).not.toThrow();
  });

  it('rejects chances outside 0 to 1, or not numbers, even when they add to 1', () => {
    expect(() => policyOf(() => habits([-0.1, 1.1, 0]))).toThrow(RangeError);
    expect(() => policyOf(() => habits([NaN, 1, 0]))).toThrow(RangeError);
    expect(() => policyOf(() => habits([0.5, 0.4, 0]))).toThrow(RangeError);
  });
});
