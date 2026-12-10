import { describe, expect, it } from '@jest/globals';

import { cardOf, categoryOf, evaluate } from './evaluate';

const RANKS = '23456789TJQKA';
const SUITS = 'shdc';
/** "As Kd ..." as card numbers. */
const cards = (text: string) =>
  text.split(' ').map((c) => cardOf(RANKS.indexOf(c[0]!), SUITS.indexOf(c[1]!)));
const score = (text: string) => evaluate(cards(text));

describe('evaluate', () => {
  it.each([
    ['2s 3h 5d 9c Jh Qs Kd', 'high-card'],
    ['2s 2h 5d 9c Jh Qs Kd', 'pair'],
    ['2s 2h 5d 5c Jh Qs Kd', 'two-pair'],
    ['2s 2h 2d 9c Jh Qs Kd', 'three-of-a-kind'],
    ['As 2h 3d 4c 5h Qs Kd', 'straight'],
    ['Ts Jh Qd Kc Ah 2s 2d', 'straight'],
    ['2s 7s 5s 9s Js Qh Kd', 'flush'],
    ['2s 2h 2d 9c 9h Qs Kd', 'full-house'],
    ['2s 2h 2d 9c 9h 9s Kd', 'full-house'],
    ['2s 2h 2d 2c Jh Qs Kd', 'four-of-a-kind'],
    ['As 2s 3s 4s 5s Qh Kd', 'straight-flush'],
  ])('%s is a %s', (text, category) => {
    expect(categoryOf(score(text))).toBe(category);
  });

  it('ranks the categories in order', () => {
    const ladder = [
      'Ks Qh 9d 7c 5h 3s 2d',
      '2s 2h 5d 9c Jh Qs Kd',
      '2s 2h 5d 5c Jh Qs Kd',
      '2s 2h 2d 9c Jh Qs Kd',
      'As 2h 3d 4c 5h Qs Kd',
      '2s 7s 5s 9s Js Qh Kd',
      '2s 2h 2d 9c 9h Qs Kd',
      '2s 2h 2d 2c Jh Qs Kd',
      'As 2s 3s 4s 5s Qh Kd',
    ].map(score);
    expect([...ladder].sort((a, b) => a - b)).toEqual(ladder);
  });

  it('breaks ties on the right cards', () => {
    // The kicker decides a pair; the sixth and seventh cards never count.
    expect(score('As Ah Kd 9c 7h 3s 2d')).toBeGreaterThan(score('As Ah Qd 9c 7h 3s 2d'));
    expect(score('As Ah Kd 9c 7h 3s 2d')).toBe(score('As Ah Kd 9c 7h 4s 3d'));
    // The wheel is the lowest straight; six-high beats it.
    expect(score('6s 2h 3d 4c 5h Qs Kd')).toBeGreaterThan(score('As 2h 3d 4c 5h Qs Kd'));
    // Two pair: the best two of three pairs, then the best remaining card.
    expect(score('Ks Kh Qd Qc 2h 2s Jd')).toBeGreaterThan(score('Ks Kh Qd Qc 3h 3s Td'));
    // Full house: the higher set of three, then the best pair.
    expect(score('9s 9h 9d 2c 2h Ks Kd')).toBeGreaterThan(score('9s 9h 9d 2c 2h Qs Qd'));
    // A flush counts its five highest cards in the suit.
    expect(score('As 9s 7s 4s 3s 2s Kd')).toBe(score('As 9s 7s 4s 3s Qd Kd'));
    // A straight flush is in one suit, not a straight with a flush beside it.
    expect(categoryOf(score('5s 6s 7s 8s 9h Ts 2s'))).toBe('flush');
  });
});
