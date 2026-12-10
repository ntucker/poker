import { describe, expect, it } from '@jest/globals';

import { PLAYER_COUNTS } from '../players/players';
import { DEFAULT_SETTINGS } from '../resources/Settings';
import { CHART, handName } from './cards';
import { categorize, exampleOf, kindOf } from './categorize';
import { HAND_KINDS } from './kinds';

describe('categorize', () => {
  it('gives every one of the 169 hands a tier, its numbers and a reason at every table size', () => {
    expect(new Set(CHART.flat().map(handName)).size).toBe(169);
    for (const hand of CHART.flat()) {
      for (const players of PLAYER_COUNTS) {
        const verdict = categorize(hand, { ...DEFAULT_SETTINGS, players });
        expect(['play', 'mid', 'junk']).toContain(verdict.tier);
        expect(verdict.winRate).toBeGreaterThan(0);
        expect(verdict.winRate).toBeLessThan(1);
        expect(verdict.playability).toBeGreaterThanOrEqual(0);
        expect(verdict.kind.reason.length).toBeGreaterThan(0);
      }
    }
  });

  it('reaches every kind from some hand, and names an example of each', () => {
    const reached = new Set(CHART.flat().map((h) => kindOf(h).id));
    expect([...reached].sort()).toEqual(HAND_KINDS.map((k) => k.id).sort());
    for (const { id } of HAND_KINDS) expect(kindOf(exampleOf(id)!).id).toBe(id);
  });
});
