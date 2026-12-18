import { describe, expect, it } from '@jest/globals';

import {
  actionChance,
  CALL,
  creditedActions,
  FACING_BET,
  FACING_RAISE,
  FIRST,
  FOLD,
  openActions,
  policyIndex,
  POLICY_SIZE,
  policyOf,
  RAISE,
  type Habits,
} from './policy';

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

describe('open and credited actions', () => {
  const facingBet = { situation: FACING_BET, price: 1, canRaise: true };
  const closed = { ...facingBet, canRaise: false };

  it('opens a raise only where it adds chips', () => {
    expect(openActions(facingBet)).toEqual([FOLD, CALL, RAISE]);
    expect(openActions(closed)).toEqual([FOLD, CALL]);
    expect(openActions({ situation: FACING_RAISE, canRaise: false })).toEqual([FOLD, CALL]);
    expect(openActions({ situation: FIRST, canRaise: false })).toHaveLength(2);
  });

  it("credits a call with the raise's chance where the raise is closed", () => {
    expect(creditedActions(closed, CALL)).toEqual([CALL, RAISE]);
    expect(creditedActions(facingBet, CALL)).toEqual([CALL]);
    expect(creditedActions(closed, FOLD)).toEqual([FOLD]);
  });

  it('moves a closed raise into the call when choosing', () => {
    const table = new Float64Array(POLICY_SIZE);
    table.set([0.2, 0.5, 0.3], policyIndex(0, 0, FACING_BET));
    const seat = { table, habits: false };
    expect(actionChance(seat, 0, 0, closed, CALL)).toBeCloseTo(0.8);
    expect(actionChance(seat, 0, 0, closed, RAISE)).toBe(0);
    expect(actionChance(seat, 0, 0, facingBet, RAISE)).toBe(0.3);
  });
});
