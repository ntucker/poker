import { describe, expect, it } from '@jest/globals';

import { wordsFor } from '../../decision/decision';
import { potSteps } from '../../outs/price';
import { decideFacingBet } from '../decide';
import { facingBetWording, neededWords, roundedMultiple } from './wording';

describe('the words facing a river bet', () => {
  it('rounds the pot needed half up, so 40% reads 2', () => {
    expect(roundedMultiple((1 - 0.4) / 0.4)).toBe(2);
    expect(neededWords((1 - 0.4) / 0.4)).toBe('Call when the pot is about 2× your call or more.');
    expect(neededWords(0.8)).toBe('Call: any pot pays for it.');
    // Never below the break-even, where a pot of 1 would still fold.
    expect(neededWords(1.2)).toBe('Call when the pot is about 1.5× your call or more.');
    expect(neededWords(Infinity)).toMatch(/^Fold/);
  });

  it('leads with the bettor’s habit when it flips the answer', () => {
    const decision = decideFacingBet(
      { showdown: { vsValue: 0, vsBluffs: 1 }, multiple: 4 },
      potSteps(20),
    );
    const words = facingBetWording(3);
    const habit = decision.factors[0]!;
    expect(wordsFor(words, habit).row(habit)).toBe('Assumed: seat 4 rarely bluffs a big bet');
    expect(wordsFor(words, habit).flip(habit, habit.flips[0]!)).toBe(
      'Call if seat 4 sometimes bluffs a big bet',
    );
    expect(words.detail(decision)).toMatch(/^You win 10% against their bets\./);
  });
});
