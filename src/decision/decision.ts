/**
 * One shape for every answer the app gives: what to do, which inputs it assumed, and the value
 * of each input that would change it. Each feature supplies a pure `decide` and its factors;
 * `decisionOf` finds the flips, and `AnswerPanel` draws the result in the feature's words.
 */

export type Action = 'fold' | 'check' | 'call' | 'bet' | 'raise';

/**
 * What to do. `size` is set for a raise. An open is a total in blinds; a raise over someone
 * else's raise is a multiple of their raise-to, so it is legal whatever that raise was (a
 * bucket such as "small" can hold raises with different minimum re-raises).
 */
export type RaiseTo = { readonly blinds: number } | { readonly timesTheirRaise: number };
export interface Verdict {
  readonly action: Action;
  readonly size?: RaiseTo;
}

/**
 * One input of a decision that the screen may not have asked for. `values` is every value
 * tried; `ordered` says they run low to high (stack depth, pot multiple, trait levels). `Id` is
 * the feature's own union of factor ids, so its words and screen can switch on `id` without a cast;
 * it has no default, so every feature declares its union.
 */
export interface Factor<Input, Value, Id extends string> {
  readonly id: Id;
  readonly values: readonly Value[];
  readonly ordered: boolean;
  readonly fallback: Value; // used when the input leaves it unset
  get(input: Input): Value | undefined;
  set(input: Input, value: Value): Input;
}

/**
 * The first value of a factor, moving away from the current value, where the verdict changes;
 * the verdict there, and the input with that value set (a tap on the flip saves `input`).
 */
export interface Flip<Input, Value> {
  readonly value: Value;
  readonly verdict: Verdict;
  readonly input: Input;
}

export interface FactorResult<Input, Value, Id extends string> {
  readonly factor: Factor<Input, Value, Id>;
  readonly value: Value; // the value the verdict used
  readonly assumed: boolean; // true when the input left it unset
  readonly flips: readonly Flip<Input, Value>[]; // empty: this factor changes nothing here
}

/**
 * `FactId` is the feature's own union of the numbers behind its verdict (`never` when it has
 * none). Like `Id` it has no default, so `detail` holds every fact the feature declares and its
 * words read one by name without a lookup that could miss.
 */
export interface Decision<Input, Id extends string, FactId extends string> {
  readonly verdict: Verdict;
  readonly factors: readonly FactorResult<Input, unknown, Id>[];
  /** Numbers behind the verdict, shown one tap behind. Worded by the feature. */
  readonly detail: Facts<FactId>;
}
/** The numbers behind a verdict, by the feature's fact ids. */
export type Facts<FactId extends string> = Readonly<Record<FactId, number>>;

/**
 * The words for one decision. Each feature supplies its own; the panel only lays them out.
 * Members are function properties, not methods, so their parameters are checked strictly: words
 * written for fewer ids than the decision has don't fit it.
 */
export interface Wording<Input, Id extends string, FactId extends string> {
  readonly verdict: (decision: Decision<Input, Id, FactId>) => string; // e.g. "Raise to 4"
  readonly factor: (result: FactorResult<Input, unknown, Id>) => string; // row label, value used
  readonly flip: (result: FactorResult<Input, unknown, Id>, flip: Flip<Input, unknown>) => string;
  readonly detail: (decision: Decision<Input, Id, FactId>) => string; // numbers, one tap away
}

/** A factor's value as `decide` reads it: the input's, else the fallback. */
export function valueOf<Input, Value>(factor: Factor<Input, Value, string>, input: Input): Value {
  return factor.get(input) ?? factor.fallback;
}

/** Two verdicts are the same when they say the same action at the same size. */
export function sameVerdict(a: Verdict, b: Verdict): boolean {
  return a.action === b.action && sameSize(a.size, b.size);
}

function sameSize(a: RaiseTo | undefined, b: RaiseTo | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  if ('blinds' in a) return 'blinds' in b && a.blinds === b.blinds;
  return 'timesTheirRaise' in b && a.timesTheirRaise === b.timesTheirRaise;
}

/**
 * The verdict for `input`, and for each factor the values that would change it: for an ordered
 * factor the nearest such value on each side of the current one, for an unordered factor every
 * such value. One factor changes at a time.
 */
export function decisionOf<Input, Id extends string, FactId extends string>(
  decide: (input: Input) => Verdict,
  input: Input,
  factors: readonly Factor<Input, unknown, Id>[],
  detail: Facts<FactId>,
): Decision<Input, Id, FactId> {
  const verdict = decide(input);
  return {
    verdict,
    factors: factors.map((factor) => resultOf(decide, input, verdict, factor)),
    detail,
  };
}

function resultOf<Input, Value, Id extends string>(
  decide: (input: Input) => Verdict,
  input: Input,
  verdict: Verdict,
  factor: Factor<Input, Value, Id>,
): FactorResult<Input, Value, Id> {
  const value = valueOf(factor, input);
  const at = factor.values.indexOf(value);
  if (at === -1) {
    throw new Error(`Factor "${factor.id}" has no value ${String(value)} among its values`);
  }
  const flipAt = (candidate: Value): Flip<Input, Value> | undefined => {
    const changed = factor.set(input, candidate);
    const there = decide(changed);
    return sameVerdict(there, verdict)
      ? undefined
      : { value: candidate, verdict: there, input: changed };
  };
  const flips = factor.ordered
    ? [
        firstFlip(factor.values.slice(0, at).reverse(), flipAt),
        firstFlip(factor.values.slice(at + 1), flipAt),
      ]
    : factor.values.filter((_, i) => i !== at).map(flipAt);
  return {
    factor,
    value,
    assumed: factor.get(input) === undefined,
    flips: flips.filter((flip) => flip !== undefined),
  };
}

/** The first of `values`, in order, where the verdict changes. */
function firstFlip<Value, F>(
  values: readonly Value[],
  flipAt: (value: Value) => F | undefined,
): F | undefined {
  for (const value of values) {
    const flip = flipAt(value);
    if (flip) return flip;
  }
  return undefined;
}
