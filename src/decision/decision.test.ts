import { describe, expect, it } from '@jest/globals';

import {
  decisionOf,
  sameVerdict,
  valueOf,
  type Factor,
  type Verdict,
  type Wording,
} from './decision';
import type { AnswerPanel } from './ui/AnswerPanel';

interface Input {
  readonly stack?: number;
  readonly seat?: string;
}

const stack: Factor<Input, number, 'stack'> = {
  id: 'stack',
  values: [10, 20, 30, 40, 50, 60],
  ordered: true,
  fallback: 30,
  get(input) {
    return input.stack;
  },
  set(input, value) {
    return { ...input, stack: value };
  },
};

const seat: Factor<Input, string, 'seat'> = {
  id: 'seat',
  values: ['early', 'middle', 'late', 'blind'],
  ordered: false,
  fallback: 'middle',
  get(input) {
    return input.seat;
  },
  set(input, value) {
    return { ...input, seat: value };
  },
};

/** Folds a short stack, raises a deep one, and calls between; raises from late at any depth. */
function decide(input: Input): Verdict {
  if (valueOf(seat, input) === 'late') return { action: 'raise', size: { blinds: 3 } };
  const depth = valueOf(stack, input);
  if (depth <= 10) return { action: 'fold' };
  if (depth >= 50) return { action: 'raise', size: { blinds: 3 } };
  return { action: 'call' };
}

describe('decisionOf', () => {
  it('keeps the nearest value on each side of an ordered factor where the verdict changes', () => {
    const [result] = decisionOf(decide, {}, [stack], {}).factors;
    expect(result!.assumed).toBe(true);
    expect(result!.value).toBe(30);
    expect(result!.flips.map((flip) => [flip.value, flip.verdict.action])).toEqual([
      [10, 'fold'],
      [50, 'raise'],
    ]);
    expect(result!.flips[1]!.input).toEqual({ stack: 50 });
  });

  it('keeps every value of an unordered factor that changes the verdict', () => {
    const decision = decisionOf(decide, { seat: 'early' }, [seat], {});
    const [result] = decision.factors;
    expect(decision.verdict).toEqual({ action: 'call' });
    expect(result!.assumed).toBe(false);
    expect(result!.flips.map((flip) => flip.value)).toEqual(['late']);
  });

  it('reports a factor that changes nothing with no flips', () => {
    const [stackResult] = decisionOf(decide, { seat: 'late' }, [stack], {}).factors;
    expect(stackResult!.flips).toEqual([]);
  });

  it('changes one factor at a time, from the input as given', () => {
    const decision = decisionOf(decide, { stack: 10 }, [stack, seat], {});
    expect(decision.verdict).toEqual({ action: 'fold' });
    // From the short stack, only "late" flips the seat; the other seats still fold.
    expect(decision.factors[1]!.flips.map((flip) => flip.input)).toEqual([
      { stack: 10, seat: 'late' },
    ]);
  });

  it('passes the detail through, keyed by the ids the feature declares', () => {
    const decision = decisionOf(decide, {}, [], { needed: 1 });
    expect(decision.detail).toEqual({ needed: 1 });
    // @ts-expect-error A misspelled fact id fails the type check.
    expect(decision.detail.neded).toBeUndefined();
  });

  it('refuses words written for fewer factor ids than the decision has (type check only)', () => {
    const stackOnly: Wording<Input, 'stack', never> = {
      verdict: () => '',
      factor: (result) => result.factor.id,
      flip: () => '',
      detail: () => '',
    };
    const decision = decisionOf(decide, {}, [stack, seat], {});
    // Never called: it type-checks a call of the panel, inference included.
    void ((panel: typeof AnswerPanel) =>
      // @ts-expect-error `factor` would be handed a "seat" row it has no words for.
      panel({ decision, wording: stackOnly }));
  });

  it('refuses a value the factor does not list', () => {
    expect(() => decisionOf(decide, { stack: 35 }, [stack], {})).toThrow('"stack" has no value 35');
  });
});

describe('sameVerdict', () => {
  it('compares the action and the size', () => {
    expect(sameVerdict({ action: 'call' }, { action: 'call' })).toBe(true);
    expect(sameVerdict({ action: 'call' }, { action: 'fold' })).toBe(false);
    expect(
      sameVerdict(
        { action: 'raise', size: { blinds: 3 } },
        { action: 'raise', size: { blinds: 3 } },
      ),
    ).toBe(true);
    expect(
      sameVerdict(
        { action: 'raise', size: { blinds: 3 } },
        { action: 'raise', size: { blinds: 4 } },
      ),
    ).toBe(false);
    expect(
      sameVerdict(
        { action: 'raise', size: { blinds: 3 } },
        { action: 'raise', size: { timesTheirRaise: 3 } },
      ),
    ).toBe(false);
    expect(sameVerdict({ action: 'raise', size: { blinds: 3 } }, { action: 'raise' })).toBe(false);
  });
});
