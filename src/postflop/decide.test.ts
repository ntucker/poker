import { describe, expect, it } from '@jest/globals';

import { parseCards } from '../hands/exactCards';
import { BLUFFS_BIG_LEVELS } from '../opponents/traits';
import { potSteps } from '../price/price';
import { decideFacingBet, neededAgainst } from './decide';
import { showdownOf } from './range';

const steps = potSteps(20);
// Beats every bluff and no value bet: a call wins exactly as often as the bettor bluffs.
const bluffCatcher = { vsValue: 0, vsBluffs: 1 };

describe('the answer facing a bet on the river', () => {
  it('calls at 40% when the pot pays 1.5 calls: 1.6 calls and 1.4 folds', () => {
    const at = (multiple: number) =>
      decideFacingBet({ showdown: bluffCatcher, multiple, bluffsBig: 'often' }, steps).verdict;
    expect(at(1.6)).toEqual({ action: 'call' });
    expect(at(1.4)).toEqual({ action: 'fold' });
  });

  it('folds at any pot past 20 calls', () => {
    // Wins 4% against a bettor who rarely bluffs: a call would need 24 calls in the pot.
    const weak = { vsValue: 0, vsBluffs: 0.4 };
    expect(neededAgainst(weak, 'rarely')).toBe(Infinity);
    const decision = decideFacingBet({ showdown: weak, multiple: 100 }, potSteps(100));
    expect(decision.verdict).toEqual({ action: 'fold' });
    expect(decision.factors.find((r) => r.factor.id === 'potMultiple')!.flips).toEqual([]);
  });

  it('names the bettor’s habit as the line that flips it', () => {
    const decision = decideFacingBet({ showdown: bluffCatcher, multiple: 4 }, steps);
    expect(decision.verdict).toEqual({ action: 'fold' });
    const habit = decision.factors[0]!;
    expect(habit).toMatchObject({ value: 'rarely', assumed: true });
    expect(habit.flips.map((flip) => [flip.value, flip.verdict.action])).toEqual([
      ['sometimes', 'call'],
    ]);
  });

  it('never needs a larger pot against a bettor who bluffs more', () => {
    const board = parseCards('KcQs8h5d5c');
    for (const hole of ['AsAh', 'KsQc', 'Qd2d', 'TsAd', 'Js9s', '3h4h']) {
      const showdown = showdownOf({ hole: parseCards(hole) as never, board });
      const needed = BLUFFS_BIG_LEVELS.map((level) => neededAgainst(showdown, level));
      expect([...needed].sort((a, b) => b - a)).toEqual(needed);
    }
  });
});
