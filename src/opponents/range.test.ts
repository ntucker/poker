import { describe, expect, it } from '@jest/globals';

import { handOf } from '../hands/cards';
import { HANDS } from '../hands/holdings';
import { cardOf } from '../hands/math/evaluate';
import { winRate } from '../hands/math/winRate';
import { band, Range, topShare, type HandOrder, type PerHolding } from './range';

/** A stand-in order until piece B computes the real ones: all-in share against one random hand. */
const ORDER: HandOrder = [...HANDS].sort((a, b) => winRate(b, 2) - winRate(a, 2));
const sum = (values: PerHolding) => values.reduce((total, v) => total + v, 0);
const highest = (range: Range) => Math.max(...range.weights);
const lowest = (range: Range) => Math.min(...range.weights);

describe('topShare', () => {
  it('counts a share in holdings', () => {
    // 0.12 × 1,326: the last hand taken is included in part.
    expect(sum(topShare(ORDER, 0.12))).toBeCloseTo(159.12, 9);
    expect(sum(topShare(ORDER, 1))).toBeCloseTo(1326, 9);
    expect(sum(topShare(ORDER, 0))).toBe(0);
  });

  it('takes hands in order, each of its holdings alike', () => {
    // AA is the first 6 holdings, so the top 9 holdings are AA and a part of the next hand.
    const included = topShare(ORDER, 9 / 1326);
    expect(ORDER[0]).toEqual(handOf('A', 'A', false));
    const parts = [...new Set(included.filter((part) => part > 0))].sort();
    expect(parts).toHaveLength(2);
    expect(parts[1]).toBe(1);
    expect(sum(included)).toBeCloseTo(9, 9);
  });

  it('refuses an order that is not the 169 hands once each', () => {
    expect(() => topShare(ORDER.slice(1), 0.1)).toThrow(RangeError);
    expect(() => topShare([ORDER[1]!, ...ORDER.slice(1)], 0.1)).toThrow(RangeError);
    expect(() => topShare(ORDER, 1.5)).toThrow(RangeError);
  });
});

describe('band', () => {
  it('holds the hands between two shares', () => {
    const middle = band(ORDER, 0.12, 0.25);
    expect(sum(middle)).toBeCloseTo(0.13 * 1326, 9);
    const top = topShare(ORDER, 0.12);
    // Together with the top 12% it makes the top 25%, holding by holding.
    expect(Array.from(middle, (part, h) => part + top[h]!)).toEqual(
      Array.from(topShare(ORDER, 0.25)),
    );
  });
});

describe('Range', () => {
  it('starts with every live holding equally likely', () => {
    const range = Range.random([cardOf(12, 0), cardOf(12, 1)]);
    // Two aces seen leave 50 cards: 1,225 holdings.
    expect(range.weights.filter((w) => w > 0)).toHaveLength(1225);
    expect(sum(range.weights)).toBeCloseTo(1, 12);
    expect(range.chanceOf(topShare(ORDER, 6 / 1326))).toBeCloseTo(1 / 1225, 12);
  });

  it('weighs holdings by how likely each takes the action', () => {
    // Every hand in the top 10% raises, none outside it: on average 10% of hands raise.
    const raised = Range.random().update(topShare(ORDER, 0.1), 1);
    // A hand that never raises keeps the floor, 2% of the 10% average rate.
    expect(highest(raised) / lowest(raised)).toBeCloseTo(1 / 0.002, 6);
  });

  it('is unchanged by an action it does not trust', () => {
    const range = Range.random();
    expect(range.update(topShare(ORDER, 0.1), 0)).toBe(range);
  });

  it('never zeroes a weight when unsure', () => {
    const none = new Float64Array(1326);
    const unsure = Range.random().update(topShare(ORDER, 0.05), 0.5).update(none, 0.5);
    expect(unsure.weights.every((w) => w > 0)).toBe(true);
    // At ½ a hand that never raises keeps about half the weight of an average hand (0.05):
    // 0.5 × 0.001 + 0.5 × 0.05, the floor being 0.001 here, against 0.5 × 1 + 0.5 × 0.05 for a
    // hand that always raises.
    const once = Range.random().update(topShare(ORDER, 0.05), 0.5);
    expect(highest(once) / lowest(once)).toBeCloseTo(0.525 / 0.0255, 9);
  });

  it('stays finite and sums to 1 after actions it thought impossible', () => {
    // A limp from the band below the raising hands, then a re-raise only raising hands make.
    const limped = Range.random().update(band(ORDER, 0.12, 0.25), 1);
    const reraised = limped.update(topShare(ORDER, 0.03), 1).update(new Float64Array(1326), 1);
    expect(reraised.weights.every((w) => Number.isFinite(w) && w > 0)).toBe(true);
    expect(sum(reraised.weights)).toBeCloseTo(1, 12);
  });

  it('refuses a likelihood or trust outside 0 to 1', () => {
    const range = Range.random();
    expect(() => range.update(new Float64Array(10), 1)).toThrow(RangeError);
    expect(() => range.update(new Float64Array(1326).fill(2), 1)).toThrow(RangeError);
    expect(() => range.update(new Float64Array(1326), 1.5)).toThrow(RangeError);
  });
});
