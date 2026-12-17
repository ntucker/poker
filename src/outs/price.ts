/**
 * The price of a call, as a pot multiple: the pot (everything the caller can win, the middle
 * plus every bet made this round) divided by the call. Players still to act behind are not
 * modeled.
 */

/** The smallest pot, in calls, at which a call that wins `winChance` of the time breaks even. */
export function multipleNeeded(winChance: number): number {
  return (1 - winChance) / winChance;
}

/**
 * `multipleNeeded` for a call on the next card, with `outs` of the `unseen` cards winning:
 * misses per hit, worked from whole numbers so an exact break-even such as 42 / 4 = 10.5 stays
 * exact.
 */
export function multipleNeededOn(outs: number, unseen: number): number {
  return (unseen - outs) / outs;
}

/** The win chance a call needs to break even when the pot is `multiple` times the call. */
export function winChanceNeeded(multiple: number): number {
  return 1 / (multiple + 1);
}

/** A positive number from a search param, such as a pot of 3 calls; else nothing yet. */
export function amountOf(text: string | undefined): number | undefined {
  const amount = Number(text);
  return text && Number.isFinite(amount) && amount > 0 ? amount : undefined;
}

/** The pot multiples a slider offers: half a call apart, finer than chips are counted at a table. */
export const POT_STEP = 0.5;

/**
 * The pots a slider offers, in half calls from 1: up to 20, or further, with room past
 * `highest` (a break-even of a one- or two-out draw, or a price from a link).
 */
export function potSteps(highest: number): readonly number[] {
  const top = Math.max(20, Math.ceil(highest / POT_STEP) * POT_STEP + 2);
  return Array.from({ length: (top - 1) / POT_STEP + 1 }, (_, i) => 1 + i * POT_STEP);
}
