import { describe, expect, it } from '@jest/globals';

import { dealOf, dealt, formatCards, holds, parseCards } from './exactCards';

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

describe('dealt', () => {
  const card = (code: string) => parseCards(code)[0]!;

  it("fills the player's two cards first, then the board", () => {
    const [hole, board] = dealt([card('As')], [], [card('Kd'), card('7c'), card('2h')], 5);
    expect(formatCards(hole)).toBe('AsKd');
    expect(formatCards(board)).toBe('7c2h');
  });

  it('leaves out a card already dealt and any past the last slot', () => {
    const [hole, board] = dealt(
      [card('As'), card('Kd')],
      [card('7c'), card('2h'), card('3h')],
      [card('As'), card('9s'), card('Ts')],
      4,
    );
    expect(formatCards(hole)).toBe('AsKd');
    expect(formatCards(board)).toBe('7c2h3h9s');
  });
});
