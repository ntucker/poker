import type { Factor } from '../decision/decision';

/**
 * The price of a call, as a pot multiple: the pot (everything the caller can win, the middle
 * plus every bet made this round) divided by the call. Players still to act behind are not
 * modeled. Every answer priced by the pot shares this module, down to the `potMultiple` factor that
 * the outs and river decisions both search.
 */

/** The smallest pot, in calls, at which a call that wins `winChance` of the time breaks even. */
export function multipleNeeded(winChance: number): number {
  return (1 - winChance) / winChance;
}

/**
 * Whether a pot of `multiple` calls pays for a call that wins `wins` times for every `losses`:
 * compared as pot × wins against losses, from whole counts, so an exact break-even calls.
 */
export function pays(multiple: number, wins: number, losses: number): boolean {
  return multiple * wins >= losses;
}

/** The win chance a call needs to break even when the pot is `multiple` times the call. */
export function winChanceNeeded(multiple: number): number {
  return 1 / (multiple + 1);
}

/** The largest pot a link may set, in calls: past twice the 46 a one-out flop draw needs. */
export const MAX_POT = 100;

/** A pot in calls from a search param, at least the call and at most `MAX_POT`; else nothing yet. */
export function potOf(text: string | undefined): number | undefined {
  const pot = Number(text);
  return text && pot >= 1 && pot <= MAX_POT ? pot : undefined;
}

/** The pot multiples a slider offers: half a call apart, finer than chips are counted at a table. */
export const POT_STEP = 0.5;

/**
 * `multiple` rounded up to a pot the slider offers. The 1e-9 keeps float error in a value that
 * is already a step (3.0000000004) from rounding it up a whole step.
 */
export function upToPotStep(multiple: number): number {
  return Math.ceil(multiple / POT_STEP - 1e-9) * POT_STEP;
}

/**
 * The pots a slider offers, in half calls from 1: up to 20, or further, with room past
 * `highest` (a break-even of a one- or two-out draw, or a price from a link), never past `MAX_POT`.
 */
export function potSteps(highest: number): readonly number[] {
  const top = Math.min(MAX_POT, Math.max(20, upToPotStep(highest) + 2));
  return Array.from({ length: (top - 1) / POT_STEP + 1 }, (_, i) => 1 + i * POT_STEP);
}

/**
 * The pot as a multiple of the call. Unset, it is the largest value, where any hand worth a call
 * calls, so the flip is the largest pot that folds. A price the player entered joins the values
 * as it is, so the verdict uses it exactly.
 */
export function potMultiple<Input extends { readonly multiple?: number }>(
  entered: number | undefined,
  steps: readonly number[],
): Factor<Input, number, 'potMultiple'> {
  return {
    id: 'potMultiple',
    values:
      entered === undefined || steps.includes(entered)
        ? steps
        : [...steps, entered].sort((a, b) => a - b),
    ordered: true,
    fallback: steps.at(-1)!,
    get(input) {
      return input.multiple;
    },
    set(input, multiple) {
      return { ...input, multiple };
    },
  };
}

/** The pots, in calls, a bet's recorded size allows: from `low`, up to `high` when it has one. */
export interface PotRange {
  readonly low: number;
  readonly high?: number;
}

/**
 * The pot to price when the player has set none: an end of `range` where every pot in it gives
 * the same answer, or `undefined` when any of the answer's break-evens falls inside it, so only
 * the player's pot can say. When every break-even is at or below `low`, every pot in the range
 * calls; when every one is above `high`, every pot folds.
 */
export function settledPot(range: PotRange, breakEvens: readonly number[]): number | undefined {
  if (breakEvens.every((needed) => needed <= range.low)) return range.low;
  const { high } = range;
  if (high !== undefined && breakEvens.every((needed) => needed > high)) return high;
  return undefined;
}
