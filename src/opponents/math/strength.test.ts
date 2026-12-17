import { describe, expect, it } from '@jest/globals';

import { HOLDINGS } from '../../hands/holdings';
import { cardOf } from '../../hands/math/evaluate';
import { BLOCKED, classOf, classOfPlace, drawsOf, FlopStrengths } from './strength';

const [SPADES, HEARTS, DIAMONDS, CLUBS] = [0, 1, 2, 3];
/** A card by rank, 2 up to 14 for the ace, and suit. */
const card = (rank: number, suit: number) => cardOf(rank - 2, suit);
const holdingOf = (a: number, b: number) =>
  HOLDINGS.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));

describe('classOfPlace', () => {
  it('cuts the top 5%, the next 15%, the next 30% and the rest', () => {
    expect(classOfPlace(0, 1000)).toBe(0);
    expect(classOfPlace(49, 1000)).toBe(0);
    expect(classOfPlace(50, 1000)).toBe(1);
    expect(classOfPlace(199, 1000)).toBe(1);
    expect(classOfPlace(200, 1000)).toBe(2);
    expect(classOfPlace(499, 1000)).toBe(2);
    expect(classOfPlace(500, 1000)).toBe(3);
  });
});

describe('FlopStrengths', () => {
  const fours = holdingOf(card(4, CLUBS), card(4, DIAMONDS));

  it('measures a hand on the board: a low pair is middling on a king-high flop', () => {
    // On K♥7♥2♣, 4♣4♦ is a pair below top pair: in the middle 30%.
    const kingHigh = new FlopStrengths([card(13, HEARTS), card(7, HEARTS), card(2, CLUBS)]);
    expect(classOf(kingHigh.flop[fours]!)).toBe(2);
    // On 4♥7♥2♣ it is three of a kind: in the top 5%.
    const fourHigh = new FlopStrengths([card(4, HEARTS), card(7, HEARTS), card(2, CLUBS)]);
    expect(classOf(fourHigh.flop[fours]!)).toBe(0);
  });

  it('flags a flush draw that is not yet strong', () => {
    const flop = new FlopStrengths([card(13, HEARTS), card(7, HEARTS), card(2, CLUBS)]);
    // 9♥8♥ has nine hearts to a flush, which would put it in the top 20%.
    const draw = flop.flop[holdingOf(card(9, HEARTS), card(8, HEARTS))]!;
    expect(classOf(draw)).toBeGreaterThan(1);
    expect(drawsOf(draw)).toBe(true);
    // 9♠8♦ has only the four sixes, for a gutshot straight.
    expect(drawsOf(flop.flop[holdingOf(card(9, SPADES), card(8, DIAMONDS))]!)).toBe(false);
  });

  it('puts holdings that tie in the best place among them: a board that plays for everyone', () => {
    // A♠K♠Q♠ with J♠ and T♠ to come: every holding plays the royal flush on the board.
    const flop = new FlopStrengths([card(14, SPADES), card(13, SPADES), card(12, SPADES)]);
    const [turn, river] = [card(11, SPADES), card(10, SPADES)];
    let live = 0;
    HOLDINGS.forEach(([a, b], holding) => {
      if ([a, b].some((c) => [...flop.cards, turn, river].includes(c))) return;
      live++;
      expect(flop.riverClass(holding, turn, river)).toBe(0);
    });
    expect(live).toBe(1081);
  });

  it('gives no strength to holdings that use a board card', () => {
    const flop = new FlopStrengths([card(13, HEARTS), card(7, HEARTS), card(2, CLUBS)]);
    expect(flop.flop[holdingOf(card(13, HEARTS), card(4, CLUBS))]).toBe(BLOCKED);
  });
});
