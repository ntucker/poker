import { describe, expect, it } from '@jest/globals';

import { decideDraw } from './decide';
import { DRAWS } from './draws';

describe('decideDraw', () => {
  it('calls at the assumed price and flips to fold at the largest pot that folds', () => {
    const decision = decideDraw(9);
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
      expect(decideDraw(outs, folds).verdict.action).toBe('fold');
      expect(decideDraw(outs, calls).verdict.action).toBe('call');
      expect(decideDraw(outs).factors[0]!.flips[0]!.value).toBe(folds);
    });
  });

  it('flips a set price to the nearest pot on the other side', () => {
    const [pot] = decideDraw(9, 3).factors;
    expect(pot!.assumed).toBe(false);
    expect(pot!.flips.map((flip) => [flip.value, flip.verdict.action])).toEqual([[4.3, 'call']]);
  });

  it('gives the exact flop and turn thresholds behind the answer', () => {
    const detail = decideDraw(9).detail;
    expect(detail.map((fact) => [fact.id, Number(fact.value.toFixed(2))])).toEqual([
      ['flopNeeded', 4.22],
      ['turnNeeded', 4.11],
    ]);
  });
});
