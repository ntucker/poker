import { describe, expect, it } from '@jest/globals';

import { DECK } from '../hands/cards';
import { holds, parseCards } from '../hands/exactCards';
import { cardNumber, evaluate } from '../hands/math/evaluate';
import { holdingScores, scorer, showdownAgainst, showdownOf, winChanceAgainst } from './range';

const board = parseCards('Kh7h2c4d9s');
const deal = (hole: string) => ({ hole: parseCards(hole) as never, board });

describe('the bettor’s range on the river', () => {
  it('holds every two cards the seven seen cards leave', () => {
    expect(holdingScores(scorer(board), [...parseCards('AsAd'), ...board])).toHaveLength(990);
  });

  it('beats the nuts never and the worst hand always', () => {
    // A♥ Q♥ makes the best flush; no straight flush or full house is possible.
    const hearts = parseCards('Kh7h2h4d9s');
    expect(showdownOf({ hole: parseCards('AhQh') as never, board: hearts })).toEqual({
      vsValue: 1,
      vsBluffs: 1,
    });
    expect(showdownOf(deal('3s5c'))).toMatchObject({ vsValue: 0 });
  });

  it('counts a tie as half', () => {
    expect(showdownAgainst(5, [5, 5, 5, 5, 5, 5, 5, 5, 5, 5])).toEqual({
      vsValue: 0.5,
      vsBluffs: 0.5,
    });
  });

  it('against one range, gives a stronger hand at least as much', () => {
    // With the player's own cards left in the range, a blocker can move a hand slightly (A♠K♠
    // beats A♠A♥ here because it holds a king the bettor can't); the claim holds for one range.
    const range = holdingScores(scorer(board), board);
    const scores = DECK.filter((card) => !holds(board, card))
      .flatMap((a, i, rest) => rest.slice(i + 1).map((b) => [a, b] as const))
      .map(([a, b]) => evaluate([...board, a, b].map(cardNumber)))
      .sort((a, b) => a - b);
    const wins = scores.map((score) =>
      winChanceAgainst(showdownAgainst(score, range), 'sometimes'),
    );
    wins.forEach((win, i) => expect(win).toBeGreaterThanOrEqual(wins[i - 1] ?? 0));
  });
});
