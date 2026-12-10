import { describe, expect, it } from '@jest/globals';

import { CHART, dealTwo, handName, handOf, handOfCards } from './cards';

describe('cards', () => {
  it('names hands with the higher rank first', () => {
    expect(handName(handOf('6', '7', true))).toBe('76s');
    expect(handName(handOf('K', 'A', false))).toBe('AKo');
    expect(handName(handOf('4', '4', true))).toBe('44');
  });

  it('lays the chart out with suited hands above the diagonal', () => {
    expect(handName(CHART[0]![1]!)).toBe('AKs');
    expect(handName(CHART[1]![0]!)).toBe('AKo');
    expect(handName(CHART[12]![12]!)).toBe('22');
  });

  it('deals two different cards', () => {
    let seed = 0;
    const random = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 500; i++) {
      const [a, b] = dealTwo(random);
      expect(a.rank === b.rank && a.suit === b.suit).toBe(false);
    }
    expect(handName(handOfCards({ rank: 'Q', suit: 'h' }, { rank: 'J', suit: 'h' }))).toBe('QJs');
  });
});
