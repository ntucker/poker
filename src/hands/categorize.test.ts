import { describe, expect, it } from '@jest/globals';

import { PLAYER_COUNTS, type PlayerCount } from '../players/players';
import { CHART, handName, handOf, type Rank } from './cards';
import { categorize, kindOf } from './categorize';
import { HAND_KINDS, type Tier } from './tiers';

/** A hand from its short name: "AKs", "AKo", "77". */
function hand(name: string) {
  return handOf(name[0] as Rank, name[1] as Rank, name[2] === 's');
}

/** The tier at a full (9), short (5) and tiny (2) table. */
function tiers(name: string): [Tier, Tier, Tier] {
  return ([9, 5, 2] as const).map((n) => categorize(hand(name), n).tier) as [Tier, Tier, Tier];
}

describe('categorize', () => {
  it('gives every one of the 169 hands a tier and a reason at every table size', () => {
    const names = new Set(CHART.flat().map(handName));
    expect(names.size).toBe(169);
    for (const h of CHART.flat()) {
      for (const players of PLAYER_COUNTS) {
        const verdict = categorize(h, players);
        expect(['play', 'mid', 'junk']).toContain(verdict.tier);
        expect(verdict.kind.reason.length).toBeGreaterThan(0);
      }
    }
  });

  it('matches the examples in the plan', () => {
    expect(categorize(hand('76s'), 9)).toMatchObject({
      tier: 'mid',
      kind: { id: 'suited-connector' },
    });
    // A pair of eights is Mid at 9 players and Play at 5.
    expect(categorize(hand('88'), 9).tier).toBe('mid');
    expect(categorize(hand('88'), 5).tier).toBe('play');
  });

  it.each([
    ['AA', 'play', 'play', 'play'],
    ['TT', 'play', 'play', 'play'],
    ['99', 'mid', 'play', 'play'],
    ['77', 'mid', 'play', 'play'],
    ['66', 'mid', 'mid', 'play'],
    ['22', 'mid', 'mid', 'play'],
    ['AKo', 'play', 'play', 'play'],
    ['AJo', 'play', 'play', 'play'],
    ['KQo', 'play', 'play', 'play'],
    ['A2s', 'play', 'play', 'play'],
    ['QJs', 'mid', 'play', 'play'],
    ['KTs', 'mid', 'play', 'play'],
    ['JTs', 'mid', 'play', 'play'],
    ['QJo', 'mid', 'mid', 'play'],
    ['ATo', 'mid', 'mid', 'play'],
    ['A9o', 'junk', 'mid', 'play'],
    ['A2o', 'junk', 'mid', 'play'],
    ['54s', 'mid', 'mid', 'mid'],
    ['T9s', 'mid', 'mid', 'mid'],
    ['K9s', 'junk', 'mid', 'mid'],
    ['K2s', 'junk', 'mid', 'mid'],
    ['Q9s', 'junk', 'junk', 'mid'],
    ['64s', 'junk', 'junk', 'mid'],
    ['J9s', 'junk', 'junk', 'mid'],
    ['K9o', 'junk', 'junk', 'mid'],
    ['43s', 'junk', 'junk', 'junk'],
    ['J8s', 'junk', 'junk', 'junk'],
    ['T9o', 'junk', 'junk', 'junk'],
    ['72o', 'junk', 'junk', 'junk'],
    ['Q9o', 'junk', 'junk', 'junk'],
  ] as const)('%s is %s / %s / %s at 9 / 5 / 2 players', (name, full, short, tiny) => {
    expect(tiers(name)).toEqual([full, short, tiny]);
  });

  it('uses one tier for every count in a band', () => {
    const bands: PlayerCount[][] = [
      [7, 8, 9],
      [4, 5, 6],
      [2, 3],
    ];
    for (const h of CHART.flat()) {
      for (const band of bands) {
        expect(new Set(band.map((n) => categorize(h, n).tier)).size).toBe(1);
      }
    }
  });

  it('never moves a hand down a tier as the table shrinks', () => {
    const rank: Record<Tier, number> = { junk: 0, mid: 1, play: 2 };
    for (const h of CHART.flat()) {
      const ladder = [9, 5, 2].map((n) => rank[categorize(h, n as PlayerCount).tier]);
      expect(ladder).toEqual([...ladder].sort());
    }
  });

  it('reaches every kind from some hand', () => {
    const reached = new Set(CHART.flat().map((h) => kindOf(h).id));
    expect([...reached].sort()).toEqual(HAND_KINDS.map((k) => k.id).sort());
  });
});
