import { describe, expect, it } from '@jest/globals';

import { handKey, handOf } from '../cards';
import { HANDS } from '../holdings';
import data from './headsup.json';
import { headsUpShare } from './headsUp';
import { seededRandom, simulateHeadsUp } from './simulate';

describe('headsUpShare', () => {
  it('matches published heads-up all-in equity', () => {
    // Pocket aces against pocket kings, averaged over suits: 81.9% (PokerStove).
    const share = headsUpShare(handOf('A', 'A', false), handOf('K', 'K', false));
    expect(Math.abs(share - 0.819)).toBeLessThan(0.005);
  });

  it('gives the two sides of each pair shares that add up to 1', () => {
    for (const hand of HANDS) {
      for (const against of HANDS) {
        expect(headsUpShare(hand, against) + headsUpShare(against, hand)).toBeCloseTo(1, 9);
      }
    }
  });

  it('lists the hands faced in chart order', () => {
    expect(data.against).toEqual(HANDS.map(handKey));
  });
});

describe('simulateHeadsUp', () => {
  it('repeats exactly from the same seed', () => {
    const run = () =>
      simulateHeadsUp(handOf('A', 'K', true), handOf('Q', 'Q', false), 500, seededRandom(3));
    expect(run()).toBe(run());
  });

  it('splits a hand against its own kind about evenly', () => {
    const share = simulateHeadsUp(
      handOf('A', 'K', false),
      handOf('A', 'K', false),
      20_000,
      seededRandom(4),
    );
    expect(Math.abs(share - 0.5)).toBeLessThan(0.01);
  });
});
