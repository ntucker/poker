import { describe, expect, it } from '@jest/globals';

import { PLAYER_COUNTS, type PlayerCount } from '../players/players';
import { CHART, dealsOf, TOTAL_DEALS } from './cards';
import { playability } from './math/playability';
import { winRate } from './math/winRate';
import { parsePick, pickedHand } from './pick';
import {
  CUTOFF_SLACK,
  DEFAULT_PLAYABILITY_WEIGHT,
  separation,
  TIER_SHARES,
  tierCuts,
  tierOf,
  type Tier,
} from './tiers';

const HANDS = CHART.flat();
const RANK: Record<Tier, number> = { junk: 0, mid: 1, play: 2 };
const hand = (name: string) => pickedHand(parsePick(name))!;
const at = (players: PlayerCount, playabilityWeight = DEFAULT_PLAYABILITY_WEIGHT) => ({
  players,
  playabilityWeight,
});

describe('tierOf', () => {
  it.each(PLAYER_COUNTS)(
    'marks about the policy share of deals Play and Mid at %i players',
    (n) => {
      const share = (tier: Tier) =>
        HANDS.filter((h) => tierOf(h, at(n)) === tier).reduce((sum, h) => sum + dealsOf(h), 0) /
        TOTAL_DEALS;
      const [play, mid] = TIER_SHARES[n];
      expect(Math.abs(share('play') - play)).toBeLessThanOrEqual(CUTOFF_SLACK);
      expect(Math.abs(share('play') + share('mid') - (play + mid))).toBeLessThanOrEqual(
        CUTOFF_SLACK,
      );
    },
  );

  it.each([0, 1, 2])(
    'cuts tiers only where the simulation can tell the hands apart (weight %i)',
    (w) => {
      // The difference between the two hands either side of a cut is more
      // than three standard errors of that difference, so a new seed would
      // swap them less than 1 time in 700.
      for (const n of PLAYER_COUNTS) {
        const { ranked, playEnd, midEnd } = tierCuts(at(n, w));
        for (const i of [playEnd, midEnd]) {
          expect(separation(ranked[i - 1]!, ranked[i]!)).toBeGreaterThan(3);
        }
      }
    },
  );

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
    // 22 takes about 12.5% of the pot at 9 players, barely above an even 11.1%.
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
