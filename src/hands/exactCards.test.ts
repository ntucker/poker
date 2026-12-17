import { describe, expect, it } from '@jest/globals';

import { dealOf, formatCards, holds, parseCards } from './exactCards';

describe('exactCards', () => {
  it('reads and writes two characters a card', () => {
    const cards = parseCards('Kh7h2c');
    expect(cards).toEqual([
      { rank: 'K', suit: 'h' },
      { rank: '7', suit: 'h' },
      { rank: '2', suit: 'c' },
    ]);
    expect(formatCards(cards)).toBe('Kh7h2c');
  });

  it('reads a param that is not all cards as none', () => {
    expect(parseCards('Kh7')).toEqual([]);
    expect(parseCards('Kx')).toEqual([]);
    expect(parseCards('kh')).toEqual([]);
    expect(parseCards(undefined)).toEqual([]);
  });

  it('makes a deal of two hole cards and a board of an allowed length', () => {
    const deal = dealOf(parseCards('AhKd'), parseCards('Kh7h2c'), [3, 4]);
    expect(deal?.hole).toEqual(parseCards('AhKd'));
    expect(deal?.board).toEqual(parseCards('Kh7h2c'));
  });

  it('refuses a card twice, a wrong hand size or a board of another length', () => {
    expect(dealOf(parseCards('AhKd'), parseCards('Ah7h2c'), [3, 4])).toBeUndefined();
    expect(dealOf(parseCards('AhAh'), parseCards('Kh7h2c'), [3, 4])).toBeUndefined();
    expect(dealOf(parseCards('Ah'), parseCards('Kh7h2c'), [3, 4])).toBeUndefined();
    expect(dealOf(parseCards('AhKdQs'), parseCards('Kh7h2c'), [3, 4])).toBeUndefined();
    expect(dealOf(parseCards('AhKd'), parseCards('Kh7h'), [3, 4])).toBeUndefined();
    expect(dealOf(parseCards('AhKd'), parseCards('Kh7h2c3d4s'), [3, 4])).toBeUndefined();
    expect(dealOf(parseCards('AhKd'), parseCards('Kh7h2c3d4s'), [5])).toBeDefined();
  });

  it('finds a card among others', () => {
    expect(holds(parseCards('AhKd'), { rank: 'K', suit: 'd' })).toBe(true);
    expect(holds(parseCards('AhKd'), { rank: 'K', suit: 'h' })).toBe(false);
  });
});
