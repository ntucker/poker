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

  it('splits each pot exactly once: the average deal wins 1 / players', () => {
    // Every seat is dealt alike, so the deal-weighted average share is even odds.
    // Sampling noise at 200,000 trials a hand keeps it within 0.001.
    PLAYER_COUNTS.forEach((players, i) => {
      const average =
        Object.entries(data.hands).reduce((sum, [name, s]) => sum + deals(name) * s[i]!, 0) / 1326;
      expect(Math.abs(average - 1 / players)).toBeLessThan(0.001);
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
});
