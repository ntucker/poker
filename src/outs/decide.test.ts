import { describe, expect, it } from '@jest/globals';

import { potSteps } from '../price/price';
import { decideDraw } from './decide';
import { DRAWS, neededFor } from './draws';

describe('decideDraw', () => {
  it('calls at the assumed price and flips to fold at the largest pot that folds', () => {
    const decision = decideDraw({ outs: 9 });
    expect(decision.verdict).toEqual({ action: 'call' });
    const [pot] = decision.factors;
    expect(pot!.assumed).toBe(true);
    expect(pot!.value).toBe(30);
    expect(pot!.flips).toHaveLength(1);
    expect(pot!.flips[0]!.value).toBe(4.2);
    expect(pot!.flips[0]!.verdict).toEqual({ action: 'fold' });
  });

  it('prices the flop on both sides of each fractional threshold', () => {
    // Exact flop thresholds: 10.75, 6.83, 4.875, 4.22, 2.92, 2.13.
    const sides = [
      [10.7, 10.8],
      [6.8, 6.9],
      [4.8, 4.9],
      [4.2, 4.3],
      [2.9, 3],
      [2.1, 2.2],
    ];
    DRAWS.forEach(({ outs }, i) => {
      const [folds, calls] = sides[i]!;
      expect(decideDraw({ outs, multiple: folds }).verdict.action).toBe('fold');
      expect(decideDraw({ outs, multiple: calls }).verdict.action).toBe('call');
      expect(decideDraw({ outs }).factors[0]!.flips[0]!.value).toBe(folds);
    });
  });

  it('flips a set price to the nearest pot on the other side', () => {
    const [pot] = decideDraw({ outs: 9, multiple: 3 }).factors;
    expect(pot!.assumed).toBe(false);
    expect(pot!.flips.map((flip) => [flip.value, flip.verdict.action])).toEqual([[4.3, 'call']]);
  });

  it('gives the exact flop and turn thresholds behind the answer', () => {
    const { needed, flopNeeded, turnNeeded } = decideDraw({ outs: 9 }).detail;
    expect([needed, flopNeeded, turnNeeded].map((value) => Number(value.toFixed(2)))).toEqual([
      4.22, 4.22, 4.11,
    ]);
  });

  it('prices the turn from its own 46 unseen cards', () => {
    // 9 outs on the turn break even at 37 / 9 = 4.11.
    expect(decideDraw({ outs: 9, unseen: 46, multiple: 4.2 }).verdict.action).toBe('call');
    expect(decideDraw({ outs: 9, multiple: 4.2 }).verdict.action).toBe('fold');
  });

  it('decides on an entered price exactly, between the steps it searches', () => {
    // 12 outs on the flop break even at 35 / 12 = 2.917.
    const at = (multiple: number) => decideDraw({ outs: 12, multiple });
    expect(at(2.95).verdict.action).toBe('call');
    expect(at(2.91).verdict.action).toBe('fold');
    expect(at(2.95).factors[0]!.flips.map((flip) => flip.value)).toEqual([2.9]);
    expect(at(100 / 3).factors[0]!.value).toBe(100 / 3);
  });

  it('flips to fold at a pot that pays for every out but not for the best ones alone', () => {
    // 12 outs need 2.92 on the flop; the 9 flush outs alone need 4.22.
    const decision = decideDraw({ outs: 12, multiple: 3, winningSteps: [9, 12] });
    expect(decision.verdict.action).toBe('call');
    const winning = decision.factors[1]!;
    expect(winning.assumed).toBe(true);
    expect(winning.value).toBe(12);
    expect(winning.flips.map((flip) => [flip.value, flip.verdict.action])).toEqual([[9, 'fold']]);
    expect(decideDraw({ outs: 12, multiple: 5, winningSteps: [9, 12] }).factors[1]!.flips).toEqual(
      [],
    );
  });

  it('lists how many outs win only when there are two or more steps', () => {
    const ids = (winningSteps?: readonly number[]) =>
      decideDraw({ outs: 12, multiple: 3, winningSteps }).factors.map((f) => f.factor.id);
    expect(ids()).toEqual(['potMultiple']);
    expect(ids([12])).toEqual(['potMultiple']);
    expect(ids([9, 12])).toEqual(['potMultiple', 'winningOuts']);
  });

  it('keeps an exact break-even exact, and calls there', () => {
    // 4 outs on the turn: 42 misses to 4 hits.
    expect(neededFor(4, 46)).toBe(10.5);
    expect(decideDraw({ outs: 4, unseen: 46, multiple: 10.5 }).verdict.action).toBe('call');
    expect(decideDraw({ outs: 4, unseen: 46, multiple: 10.4 }).verdict.action).toBe('fold');
  });

  it('flips only to prices the screen offers', () => {
    const steps = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
    const [pot] = decideDraw({ outs: 9, multiple: 3, potSteps: steps }).factors;
    expect(pot!.flips.map((flip) => flip.value)).toEqual([4.5]);
  });

  it('finds the fold line past 30 when the screen offers those pots', () => {
    // One out on the turn needs 45.
    const decision = decideDraw({ outs: 1, unseen: 46, multiple: 45, potSteps: potSteps(45) });
    expect(decision.verdict.action).toBe('call');
    expect(decision.factors[0]!.flips.map((flip) => flip.value)).toEqual([44.5]);
  });

  it('says when seeing both cards would change the answer, and only then', () => {
    // 12 outs on the flop: 35 / 12 = 2.92 for the next card, 595 / 486 = 1.22 for both.
    const folds = decideDraw({ outs: 12, multiple: 2.5, cards: 'either' });
    expect(folds.verdict.action).toBe('fold');
    const [cards] = folds.factors;
    expect(cards!.factor.id).toBe('cardsSeen');
    expect(cards!.flips.map((flip) => [flip.value, flip.verdict.action])).toEqual([[2, 'call']]);
    const calls = decideDraw({ outs: 12, multiple: 3, cards: 'either' });
    expect(calls.factors.map((result) => result.factor.id)).toEqual(['potMultiple']);
    expect(calls.detail).toMatchObject({ needed: 35 / 12, cards: 1 });
  });

  it('prices both cards when the call sees them, from whole counts', () => {
    // 9 outs: 703 pairs of cards miss and 378 hit, so both cards break even at 1.86.
    expect(neededFor(9, 47, 2)).toBe(703 / 378);
    expect(decideDraw({ outs: 9, multiple: 3, cards: 2 }).verdict.action).toBe('call');
    expect(decideDraw({ outs: 9, multiple: 1.8, cards: 2 }).verdict.action).toBe('fold');
    expect(decideDraw({ outs: 9, multiple: 3, cards: 2 }).detail).toMatchObject({ cards: 2 });
  });
});
