import { describe, expect, it } from '@jest/globals';

import { CHART, handName, handOf, type Rank } from '../cards';
import { PLAYER_COUNTS } from '../../players/players';
import data from './win-share.json';
import { winRate } from './winRate';

const HANDS = CHART.flat();
/** How many of the 1,326 two-card deals make the hand. */
const deals = (name: string) => (name.length === 2 ? 6 : name.endsWith('s') ? 4 : 12);

describe('win-share.json', () => {
  it('has every hand at every table size, and nothing else', () => {
    expect(data.players).toEqual([...PLAYER_COUNTS]);
    expect(Object.keys(data.hands).sort()).toEqual(HANDS.map(handName).sort());
    for (const shares of Object.values(data.hands)) expect(shares).toHaveLength(8);
  });

  it('splits each pot exactly once: the average deal takes 1 / players', () => {
    // Every seat is dealt alike, so the deal-weighted average share is even
    // odds. This catches dealing and split-pot mistakes, not a wrong hand
    // ranking (any ranking passes); evaluate.test.ts covers that. At 10,000,000
    // trials a hand the noise is under 0.0001.
    PLAYER_COUNTS.forEach((players, i) => {
      const average =
        Object.entries(data.hands).reduce((sum, [name, s]) => sum + deals(name) * s[i]!, 0) / 1326;
      expect(Math.abs(average - 1 / players)).toBeLessThan(0.0004);
    });
  });

  it('wins less as players join', () => {
    for (const hand of HANDS) {
      const shares = PLAYER_COUNTS.map((n) => winRate(hand, n));
      expect(shares).toEqual([...shares].sort((a, b) => b - a));
    }
  });

  it('matches published heads-up equity against a random hand', () => {
    // PokerStove's figures, to within sampling noise.
    const published: [Rank, Rank, boolean, number][] = [
      ['A', 'A', false, 0.852],
      ['K', 'K', false, 0.824],
      ['A', 'K', true, 0.67],
      ['A', 'K', false, 0.653],
      ['2', '2', false, 0.503],
      ['7', '2', false, 0.346],
      ['3', '2', false, 0.323],
    ];
    for (const [a, b, suited, share] of published) {
      expect(Math.abs(winRate(handOf(a, b, suited), 2) - share)).toBeLessThan(0.004);
    }
  });

  it('matches an independent simulation at 6 and 9 players', () => {
    // A separate C program with its own evaluator and random source, 4,000,000
    // deals a cell: [hand, share at 6, share at 9].
    const independent: [Rank, Rank, boolean, number, number][] = [
      ['A', 'A', false, 0.4916, 0.3458],
      ['T', '9', true, 0.2237, 0.1613],
      ['2', '2', false, 0.1548, 0.1253],
    ];
    for (const [a, b, suited, six, nine] of independent) {
      const h = handOf(a, b, suited);
      expect(Math.abs(winRate(h, 6) - six)).toBeLessThan(0.002);
      expect(Math.abs(winRate(h, 9) - nine)).toBeLessThan(0.002);
    }
  });
});
