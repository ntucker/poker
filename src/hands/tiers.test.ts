import { describe, expect, it } from '@jest/globals';

import { PLAYER_COUNTS, type PlayerCount } from '../players/players';
import { CHART, handOf, type Hand, type Rank } from './cards';
import { playability } from './math/playability';
import { winRate } from './math/winRate';
import { TIER_SHARES, tierOf, type Tier } from './tiers';

const HANDS = CHART.flat();
const RANK: Record<Tier, number> = { junk: 0, mid: 1, play: 2 };
const hand = (name: string) => handOf(name[0] as Rank, name[1] as Rank, name[2] === 's');
const at = (players: PlayerCount, playabilityWeight = 1) => ({ players, playabilityWeight });
const deals = (h: Hand) => (h.high === h.low ? 6 : h.suited ? 4 : 12);

describe('tierOf', () => {
  it.each(PLAYER_COUNTS)('marks the policy share of deals Play and Mid at %i players', (n) => {
    const share = (tier: Tier) =>
      HANDS.filter((h) => tierOf(h, at(n)) === tier).reduce((sum, h) => sum + deals(h), 0) / 1326;
    const [play, mid] = TIER_SHARES[n];
    // Whole hands only, so a tier overshoots by less than one hand's 12 deals.
    expect(share('play') - play).toBeGreaterThanOrEqual(0);
    expect(share('play') - play).toBeLessThan(12 / 1326);
    expect(share('play') + share('mid') - (play + mid)).toBeLessThan(12 / 1326);
  });

  it('never puts a hand below one that wins less and plays no better', () => {
    for (const n of PLAYER_COUNTS) {
      for (const a of HANDS) {
        for (const b of HANDS) {
          if (winRate(a, n) > winRate(b, n) && playability(a) >= playability(b)) {
            expect(RANK[tierOf(a, at(n))]).toBeGreaterThanOrEqual(RANK[tierOf(b, at(n))]);
          }
        }
      }
    }
  });

  it('moves a hand at most one tier against the trend as the table shrinks', () => {
    // Fewer opponents mostly lift hands, but not all: suited connectors win
    // less heads-up, and hands at a cutoff can swap places by a fraction of a
    // point. A drop from Play straight to Junk would be a policy bug.
    for (const h of HANDS) {
      const ladder = [9, 8, 7, 6, 5, 4, 3, 2].map((n) => RANK[tierOf(h, at(n as PlayerCount))]);
      ladder.slice(1).forEach((rank, i) => expect(rank).toBeGreaterThanOrEqual(ladder[i]! - 1));
    }
  });

  it('ranks on win rate alone at weight 0, and lifts pairs as the weight grows', () => {
    // 22 wins 12.6% at 9 players, about as often as KTo: Junk on the numbers alone.
    expect(tierOf(hand('22'), at(9, 0))).toBe('junk');
    expect(RANK[tierOf(hand('66'), at(9, 2))]).toBeGreaterThan(RANK[tierOf(hand('66'), at(9, 0))]);
  });

  it.each([
    ['AA', 'play', 'play'],
    ['KK', 'play', 'play'],
    ['AKs', 'play', 'play'],
    ['72o', 'junk', 'junk'],
    ['32o', 'junk', 'junk'],
  ] as const)('%s is %s at 9 players and %s at 2', (name, full, headsUp) => {
    expect(tierOf(hand(name), at(9))).toBe(full);
    expect(tierOf(hand(name), at(2))).toBe(headsUp);
  });
});
