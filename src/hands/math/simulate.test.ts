import { describe, expect, it } from '@jest/globals';

import { handOf } from '../cards';
import { seededRandom, winShare } from './simulate';

describe('winShare', () => {
  it('matches published heads-up equity against a random hand', () => {
    const random = seededRandom(1);
    // PokerStove: AA 85.2%, 72o 34.6%. 20,000 trials land within about 0.7 points.
    const aces = winShare(handOf('A', 'A', false), 2, 20_000, random);
    const sevenTwo = winShare(handOf('7', '2', false), 2, 20_000, random);
    expect(Math.abs(aces - 0.852)).toBeLessThan(0.01);
    expect(Math.abs(sevenTwo - 0.346)).toBeLessThan(0.01);
  });

  it('repeats exactly from the same seed', () => {
    const run = () => winShare(handOf('K', 'Q', true), 6, 500, seededRandom(7));
    expect(run()).toBe(run());
  });
});
