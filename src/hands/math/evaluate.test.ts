import { describe, expect, it } from '@jest/globals';

import { rankValue, SUITS, type Rank, type Suit } from '../cards';
import { cardNumber, cardOf, categoryOf, evaluate } from './evaluate';
import { seededRandom } from './simulate';

/** "As Kd ..." as card numbers. */
const cards = (text: string) =>
  text.split(' ').map((c) => cardOf(rankValue(c[0] as Rank) - 2, SUITS.indexOf(c[1] as Suit)));
const score = (text: string) => evaluate(cards(text));

describe('evaluate', () => {
  it('numbers a screen card as suit * 13 + rank, from 0 for a two', () => {
    expect(cardNumber({ rank: '2', suit: 's' })).toBe(0);
    expect(cardNumber({ rank: 'A', suit: 's' })).toBe(12);
    expect(cardNumber({ rank: 'A', suit: 'c' })).toBe(51);
  });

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

  it('orders hands on a shared board as scoring all 21 five-card hands would', () => {
    // Two players' sevens on one board, as the simulation compares them; the
    // slow way picks each player's best five by the textbook rules.
    const random = seededRandom(3, 'evaluate');
    for (let deal = 0; deal < 5000; deal++) {
      const deck = Array.from({ length: 52 }, (_, i) => i);
      for (let i = 0; i < 9; i++) {
        const j = i + Math.floor(random() * (52 - i));
        [deck[i], deck[j]] = [deck[j]!, deck[i]!];
      }
      const board = deck.slice(0, 5);
      const mine = [...board, deck[5]!, deck[6]!];
      const theirs = [...board, deck[7]!, deck[8]!];
      expect(Math.sign(evaluate(mine) - evaluate(theirs))).toBe(
        Math.sign(compareKeys(best(mine), best(theirs))),
      );
    }
  });
});

/** The best five-card value among the 21 in seven cards. */
function best(seven: readonly number[]): number[] {
  let top: number[] = [];
  for (let a = 0; a < 7; a++) {
    for (let b = a + 1; b < 7; b++) {
      const key = slowKey(seven.filter((_, i) => i !== a && i !== b));
      if (compareKeys(key, top) > 0) top = key;
    }
  }
  return top;
}

/** A five-card hand's value by the textbook rules: [category, ranks to compare in order]. */
function slowKey(five: readonly number[]): number[] {
  const ranks = five.map((c) => c % 13).sort((a, b) => b - a);
  const flush = new Set(five.map((c) => Math.floor(c / 13))).size === 1;
  const unique = [...new Set(ranks)];
  const wheel = unique.join() === '12,3,2,1,0';
  const straight = unique.length === 5 && (ranks[0]! - ranks[4]! === 4 || wheel);
  const top = wheel ? 3 : ranks[0]!;
  // Ranks grouped by how many of each: biggest group first, then highest rank.
  const groups = unique
    .map((r) => [ranks.filter((x) => x === r).length, r] as const)
    .sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const shape = groups.map(([n]) => n).join('');
  const byGroup = groups.map(([, r]) => r);
  if (straight && flush) return [8, top];
  if (shape === '41') return [7, ...byGroup];
  if (shape === '32') return [6, ...byGroup];
  if (flush) return [5, ...ranks];
  if (straight) return [4, top];
  if (shape === '311') return [3, ...byGroup];
  if (shape === '221') return [2, ...byGroup];
  if (shape === '2111') return [1, ...byGroup];
  return [0, ...ranks];
}

function compareKeys(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? -1) - (b[i] ?? -1);
    if (d) return d;
  }
  return 0;
}
