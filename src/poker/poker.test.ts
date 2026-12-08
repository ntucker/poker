import { describe, expect, it } from 'vitest';

import { parseCards, seededRng } from './cards';
import { allHandCodes, comboCount, handCode, parseRange } from './hands';
import {
  callEV,
  countOuts,
  dealDrawSpot,
  denyingBetFraction,
  hasFlush,
  hasStraight,
  hitByRiver,
  hitNextCard,
  potOddsNeeded,
  ruleOf2And4,
} from './odds';
import { openRange, recommend, tier } from './preflop';

describe('hands', () => {
  it('names hands with the higher rank first', () => {
    const [a, b] = parseCards('Jd Qd');
    expect(handCode(a, b)).toBe('QJs');
    const [c, d] = parseCards('7h 7c');
    expect(handCode(c, d)).toBe('77');
  });

  it('covers all 1,326 combos with 169 hand codes', () => {
    const codes = allHandCodes().flat();
    expect(new Set(codes).size).toBe(169);
    expect(codes.reduce((n, c) => n + comboCount(c), 0)).toBe(1326);
  });

  it('parses range notation', () => {
    expect([...parseRange('TT+')]).toEqual(['TT', 'JJ', 'QQ', 'KK', 'AA']);
    expect([...parseRange('ATs+')].sort()).toEqual(['AJs', 'AKs', 'AQs', 'ATs']);
    expect([...parseRange('A5s-A2s')].sort()).toEqual(['A2s', 'A3s', 'A4s', 'A5s']);
    expect([...parseRange('22-44')].sort()).toEqual(['22', '33', '44']);
    expect([...parseRange('KQo, T9s')]).toEqual(['KQo', 'T9s']);
  });

  it('nests opening ranges: every early open is also a late open', () => {
    for (const hand of openRange('early')) expect(openRange('late').has(hand)).toBe(true);
    for (const hand of openRange('middle')) expect(openRange('late').has(hand)).toBe(true);
  });
});

describe('preflop', () => {
  it('re-raises premiums and calls raises with small pairs', () => {
    expect(recommend('AA', 'early', 'raised')).toBe('raise');
    expect(recommend('55', 'late', 'raised')).toBe('call');
  });

  it('plays medium hands by position', () => {
    expect(recommend('QJo', 'early', 'unopened')).toBe('fold');
    expect(recommend('QJo', 'late', 'unopened')).toBe('raise');
    expect(recommend('65s', 'early', 'unopened')).toBe('fold');
    expect(recommend('65s', 'late', 'unopened')).toBe('raise');
    expect(recommend('QJo', 'middle', 'raised')).toBe('fold');
  });

  it('never limps first in', () => {
    for (const row of allHandCodes())
      for (const hand of row) expect(recommend(hand, 'middle', 'unopened')).not.toBe('call');
  });

  it("puts the user's medium examples in the medium tier", () => {
    expect(tier('QJo')).toBe('medium');
    expect(tier('65s')).toBe('medium');
    expect(tier('33')).toBe('medium');
    expect(tier('KK')).toBe('premium');
    expect(tier('72o')).toBe('weak');
  });
});

describe('odds', () => {
  it('spots flushes and wheel straights', () => {
    expect(hasFlush(parseCards('2h 5h 9h Jh Kh'))).toBe(true);
    expect(hasStraight(parseCards('Ah 2c 3d 4s 5h'))).toBe(true);
    expect(hasStraight(parseCards('Qh Kc Ad 2s 3h'))).toBe(false);
  });

  it('counts 9 outs for a flush draw and 8 for an open-ended straight draw', () => {
    expect(countOuts(parseCards('Ah Kh'), parseCards('2h 7h Jc')).cards).toHaveLength(9);
    expect(countOuts(parseCards('9c 8d'), parseCards('7s 6h 2c')).cards).toHaveLength(8);
    expect(countOuts(parseCards('9c 8d'), parseCards('6s 5h Kc')).cards).toHaveLength(4);
  });

  it('counts a combo draw once per card: 15 outs', () => {
    const outs = countOuts(parseCards('9h 8h'), parseCards('7h 6c 2h'));
    expect(outs.cards).toHaveLength(15);
  });

  it('matches the standard odds table', () => {
    expect(hitNextCard(9, 47)).toBeCloseTo(0.191, 3);
    expect(hitNextCard(9, 46)).toBeCloseTo(0.196, 3);
    expect(hitByRiver(9)).toBeCloseTo(0.35, 2);
    expect(hitByRiver(8)).toBeCloseTo(0.315, 3);
    expect(ruleOf2And4(9, 2)).toBeCloseTo(0.35, 2);
    expect(ruleOf2And4(15, 2)).toBeCloseTo(0.53, 2);
    expect(hitByRiver(15)).toBeCloseTo(0.541, 3);
  });

  it('computes pot odds and EV', () => {
    // A pot-sized bet: $10 to call into $20 needs a third of the final pot.
    expect(potOddsNeeded(20, 10)).toBeCloseTo(1 / 3);
    expect(callEV(1 / 3, 20, 10)).toBeCloseTo(0);
    expect(callEV(0.196, 20, 10)).toBeLessThan(0);
  });

  it('finds the bet that denies a flush draw its price', () => {
    // A one-card flush draw (~19.6%) needs a bet of about a third of the pot.
    expect(denyingBetFraction(9 / 46)).toBeCloseTo(0.32, 2);
  });

  it('deals repeatable draw spots with outs', () => {
    const a = dealDrawSpot(seededRng(7));
    const b = dealDrawSpot(seededRng(7));
    expect(a).toEqual(b);
    for (let seed = 1; seed < 50; seed++) {
      expect(dealDrawSpot(seededRng(seed)).outs.cards.length).toBeGreaterThanOrEqual(4);
    }
  });
});
