import { describe, expect, it } from '@jest/globals';

import { DEFAULT_SETTINGS } from '../resources/Settings';
import { answer, isOver, newRound, ROUND_LENGTH } from './round';

const at = (players: 5 | 9) => ({ ...DEFAULT_SETTINGS, players });

describe('practice round', () => {
  it('takes one answer per hand and ends after the last', () => {
    let round = newRound();
    for (let i = 0; i < ROUND_LENGTH; i++) {
      expect(isOver(round)).toBe(false);
      round = answer(round, 'mid', i % 3 === 0 ? 'junk' : 'mid', at(9));
    }
    expect(isOver(round)).toBe(true);
    expect(round.played).toBe(ROUND_LENGTH);
    expect(round.right).toBe(13);
  });

  it('keeps a streak that resets on a miss, and the last hand to explain', () => {
    let round = newRound();
    const first = round.cards;
    round = answer(round, 'play', 'play', at(9));
    round = answer(round, 'play', 'play', at(9));
    expect(round.streak).toBe(2);
    round = answer(round, 'junk', 'mid', at(5));
    expect(round.streak).toBe(0);
    expect(round.last).toMatchObject({ guess: 'junk', answer: 'mid', options: at(5) });
    expect(round.last?.cards).not.toBe(first);
  });
});
