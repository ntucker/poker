import { describe, expect, it } from '@jest/globals';

import {
  cardsOf,
  CHART,
  dealTwo,
  handIndex,
  handKey,
  handOf,
  handOfCards,
  handOfKey,
  HANDS,
} from './cards';

describe('cards', () => {
  it('reads a short code back into its hand', () => {
    for (const hand of HANDS) expect(handOfKey(handKey(hand))).toBe(hand);
    expect(() => handOfKey('AKx')).toThrow(RangeError);
  });

  it('draws a hand as two cards that keep its suitedness', () => {
    for (const name of ['T9s', 'J8o', '77']) {
      const hand = HANDS.find((h) => handKey(h) === name)!;
      expect(handKey(handOfCards(...cardsOf(hand)))).toBe(name);
    }
  });

  it('places each starting hand in chart order, and refuses one not in the chart', () => {
    expect(HANDS[handIndex(handOf('A', 'K', true))]).toEqual(handOf('A', 'K', true));
    expect(handIndex(handOf('2', '2', false))).toBe(168);
    expect(() => handIndex({ high: '2', low: 'A', suited: true })).toThrow(RangeError);
  });

  it('names hands with the higher rank first', () => {
    expect(handKey(handOf('6', '7', true))).toBe('76s');
    expect(handKey(handOf('K', 'A', false))).toBe('AKo');
    expect(handKey(handOf('4', '4', true))).toBe('44');
  });

  it('lays the chart out with suited hands above the diagonal', () => {
    expect(handKey(CHART[0]![1]!)).toBe('AKs');
    expect(handKey(CHART[1]![0]!)).toBe('AKo');
    expect(handKey(CHART[12]![12]!)).toBe('22');
  });

  it('deals two different cards', () => {
    let seed = 0;
    const random = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 500; i++) {
      const [a, b] = dealTwo(random);
      expect(a.rank === b.rank && a.suit === b.suit).toBe(false);
    }
    expect(handKey(handOfCards({ rank: 'Q', suit: 'h' }, { rank: 'J', suit: 'h' }))).toBe('QJs');
  });
});
