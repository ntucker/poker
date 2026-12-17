import { describe, expect, it } from '@jest/globals';

import { handIndex, handOf } from '../../hands/cards';
import { HOLDINGS } from '../../hands/holdings';
import { cardOf, evaluate } from '../../hands/math/evaluate';
import { seededRandom } from '../../hands/math/simulate';
import { cellOfDeal, cellWeights, dealCells, flopFamilies, forEachPair, HAND_PAIRS } from './deals';
import { cellParts, RESULTS } from './game';
import { FlopStrengths } from './strength';

const [SPADES, HEARTS, DIAMONDS, CLUBS] = [0, 1, 2, 3];
/** A card by rank, 2 up to 14 for the ace, and suit. */
const card = (rank: number, suit: number) => cardOf(rank - 2, suit);
const holdingOf = (a: number, b: number) =>
  HOLDINGS.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));

describe('flopFamilies', () => {
  it('stands for every flop once', () => {
    const families = flopFamilies();
    expect(families).toHaveLength(1755);
    expect(families.reduce((sum, { weight }) => sum + weight, 0)).toBe(22100);
  });
});

describe('dealCells', () => {
  const flop = new FlopStrengths(flopFamilies()[400]!.cards);

  it('gives the showdown an exact evaluator gives the same cards', () => {
    let deals = 0;
    for (const [mine, theirs] of [
      ['A', 'K'],
      ['7', '2'],
      ['5', '5'],
    ] as const) {
      const hand = handIndex(handOf(mine, theirs, false));
      dealCells(
        flop,
        hand,
        handIndex(handOf('Q', 'J', true)),
        300,
        seededRandom(3),
        (cell, deal) => {
          const board = [...flop.cards, deal.turn, deal.river];
          const me = evaluate([...HOLDINGS[deal.mine]!, ...board]);
          const them = evaluate([...HOLDINGS[deal.theirs]!, ...board]);
          expect(cell % RESULTS).toBe(me > them ? 2 : me === them ? 1 : 0);
          deals++;
        },
      );
    }
    expect(deals).toBeGreaterThan(600);
  });

  it('never deals a card twice', () => {
    const aces = handIndex(handOf('A', 'A', false));
    dealCells(flop, aces, aces, 500, seededRandom(4), (_, deal) => {
      const cards = [...HOLDINGS[deal.mine]!, ...HOLDINGS[deal.theirs]!, ...flop.cards];
      cards.push(deal.turn, deal.river);
      expect(new Set(cards).size).toBe(9);
    });
  });

  it('gives the player the same information key whatever the opponent holds', () => {
    // The player decides by its own strengths (with the betting); a deal's cell carries them
    // from the player's cards and the board alone, so the opponent's cards never move them.
    const flop = new FlopStrengths([card(13, HEARTS), card(7, HEARTS), card(2, CLUBS)]);
    const mine = holdingOf(card(9, HEARTS), card(8, HEARTS));
    const [turn, river] = [card(6, SPADES), card(3, HEARTS)];
    const against = [
      holdingOf(card(14, SPADES), card(14, CLUBS)),
      holdingOf(card(7, SPADES), card(2, DIAMONDS)),
      holdingOf(card(10, HEARTS), card(5, CLUBS)),
    ].map((theirs) => cellParts(cellOfDeal(flop, { mine, theirs, turn, river })));
    expect(new Set(against.map(({ opponent }) => opponent.join())).size).toBe(3);
    for (const { player } of against) expect(player).toEqual(against[0]!.player);
  });
});

describe('forEachPair', () => {
  it('hands each pair its own cells from every part', () => {
    const part = (cells: number[][]) => {
      const capacity = 2;
      const flat = new Uint32Array(HAND_PAIRS * capacity);
      const count = new Uint32Array(HAND_PAIRS);
      cells.forEach((own, pair) => {
        flat.set(own, pair * capacity);
        count[pair] = own.length;
      });
      return { cells: flat, count, capacity };
    };
    const deals = [part([[7], [3, 4]]), part([[8, 9], []])];
    const seen: [number, number[]][] = [];
    forEachPair(deals, (pair, cells) => {
      if (cells.length > 0) seen.push([pair, [...cells]]);
    });
    expect(seen).toEqual([
      [0, [7]],
      [1, [3, 4]],
      [0, [8, 9]],
    ]);
    const weights = cellWeights(deals, (pair) => (pair === 0 ? 2 : 1));
    expect([weights[7], weights[3], weights[8], weights[0]]).toEqual([2, 1, 2, 0]);
  });
});
