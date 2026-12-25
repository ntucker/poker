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
 * one of the feature's factor ids; it has no default, so every factor names its own.
 */
export interface Factor<Input, Value, Id extends string> {
  readonly id: Id;
  readonly values: readonly Value[];
  readonly ordered: boolean;
  readonly fallback: Value; // used when the input leaves it unset
  /** Left out of the decision where it changes nothing, rather than shown as a row that can't. */
  readonly onlyWhenFlips?: true;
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
 * The ids of a feature's factors. Here and below, `Values` maps each id a decision may list to
 * the type of its values, such as `{ stack: StackDepth; callers: number }`, so a factor's value
 * always has the type its id names. A decision lists only the factors that matter to it.
 */
export type FactorId<Values extends object> = keyof Values & string;

/** Any one of a feature's factors: a union on `id`, each with its own value type. */
export type AnyFactor<Input, Values extends object> = {
  [Id in FactorId<Values>]: Factor<Input, Values[Id], Id>;
}[FactorId<Values>];

/**
 * Any one line of a feature's answer. Its words come from `rowOf` and `flipOf`, and `resultFor`
 * finds one by id; each gives its value the type its id names.
 */
export type AnyFactorResult<Input, Values extends object> = {
  [Id in FactorId<Values>]: FactorResult<Input, Values[Id], Id>;
}[FactorId<Values>];

/**
 * `FactId` is the feature's own union of the numbers behind its verdict (`never` when it has
 * none). Like `Values` it has no default, so `detail` holds every fact the feature declares and
 * its words read one by name without a lookup that could miss.
 */
export interface Decision<Input, Values extends object, FactId extends string> {
  readonly verdict: Verdict;
  readonly factors: readonly AnyFactorResult<Input, Values>[];
  /** Numbers behind the verdict, shown one tap behind. Worded by the feature. */
  readonly detail: Facts<FactId>;
}
/** The numbers behind a verdict, by the feature's fact ids. */
export type Facts<FactId extends string> = Readonly<Record<FactId, number>>;

/**
 * The words for one decision. Each feature supplies its own; the panel only lays them out.
 * `factors` has words for every factor id, each typed by that factor's values. Members are
 * function properties, not methods, so their parameters are checked strictly: words written for
 * fewer ids than the decision has don't fit it.
 */
export interface Wording<Input, Values extends object, FactId extends string> {
  readonly verdict: (decision: Decision<Input, Values, FactId>) => string; // e.g. "Raise to 4"
  readonly factors: { readonly [Id in FactorId<Values>]: FactorWords<Input, Values[Id], Id> };
  readonly detail: (decision: Decision<Input, Values, FactId>) => string; // numbers, one tap away
}

/** The words for one factor: its row, and the line for each value that flips the answer. */
export interface FactorWords<Input, Value, Id extends string> {
  readonly row: (result: FactorResult<Input, Value, Id>) => string; // row label, value used
  readonly flip: (result: FactorResult<Input, Value, Id>, flip: Flip<Input, Value>) => string;
}

/** The row for `result`, in the words its factor's id names. */
export function rowOf<
  Input,
  Values extends object,
  FactId extends string,
  Id extends FactorId<Values>,
>(wording: Wording<Input, Values, FactId>, result: FactorResult<Input, Values[Id], Id>): string {
  return wording.factors[result.factor.id].row(result);
}

/** The line for one of `result`'s flips, in the words its factor's id names. */
export function flipOf<
  Input,
  Values extends object,
  FactId extends string,
  Id extends FactorId<Values>,
>(
  wording: Wording<Input, Values, FactId>,
  result: FactorResult<Input, Values[Id], Id>,
  flip: Flip<Input, Values[Id]>,
): string {
  return wording.factors[result.factor.id].flip(result, flip);
}

/** The line for factor `id`, when the decision lists it. */
export function resultFor<
  Input,
  Values extends object,
  FactId extends string,
  Id extends FactorId<Values>,
>(
  decision: Decision<Input, Values, FactId>,
  id: Id,
): FactorResult<Input, Values[Id], Id> | undefined {
  return decision.factors.find(
    (result): result is FactorResult<Input, Values[Id], Id> => result.factor.id === id,
  );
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
export function decisionOf<Input, Values extends object, FactId extends string>(
  decide: (input: Input) => Verdict,
  input: Input,
  factors: readonly AnyFactor<Input, Values>[],
  detail: Facts<FactId>,
): Decision<Input, Values, FactId> {
  const verdict = decide(input);
  return {
    verdict,
    // Each result keeps its own factor's id and value type, which `map` can't express.
    factors: factors
      .map((factor) => resultOf(decide, input, verdict, factor) as AnyFactorResult<Input, Values>)
      .filter((result) => !result.factor.onlyWhenFlips || result.flips.length > 0),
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
