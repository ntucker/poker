import { describe, expect, it } from '@jest/globals';

import { handOf } from '../cards';
import { seededRandom, winShares } from './simulate';

describe('winShares', () => {
  it('matches published heads-up equity against a random hand', () => {
    const random = seededRandom(1);
    // PokerStove: AA 85.2%, 72o 34.6%. 20,000 trials land within about 0.7 points.
    const aces = winShares(handOf('A', 'A', false), 2, 20_000, random)[0]!;
    const sevenTwo = winShares(handOf('7', '2', false), 2, 20_000, random)[0]!;
    expect(Math.abs(aces - 0.852)).toBeLessThan(0.01);
    expect(Math.abs(sevenTwo - 0.346)).toBeLessThan(0.01);
  });

  it('repeats exactly from the same seed', () => {
    const run = () => winShares(handOf('K', 'Q', true), 6, 500, seededRandom(7));
    expect(run()).toEqual(run());
  });

  it('deals every table size fairly from one deal', () => {
    // An independent simulation, 4,000,000 deals a cell: AA takes 49.2% at 6
    // players and 34.6% at 9. 40,000 deals land within about 0.8 points.
    const shares = winShares(handOf('A', 'A', false), 9, 40_000, seededRandom(5));
    expect(shares).toHaveLength(8);
    expect(Math.abs(shares[4]! - 0.4916)).toBeLessThan(0.008);
    expect(Math.abs(shares[7]! - 0.3458)).toBeLessThan(0.008);
  });

  it('refuses a trial count that is not a whole number above 0', () => {
    expect(() => winShares(handOf('A', 'A', false), 2, 0, seededRandom(1))).toThrow(RangeError);
    expect(() => winShares(handOf('A', 'A', false), 2, 2.5, seededRandom(1))).toThrow(RangeError);
  });
});
