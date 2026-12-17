/**
 * The price of a call, as a pot multiple: the pot (everything the caller can win, the middle
 * plus every bet made this round) divided by the call. Players still to act behind are not
 * modeled.
 */

/** The smallest pot, in calls, at which a call that wins `winChance` of the time breaks even. */
export function multipleNeeded(winChance: number): number {
  return (1 - winChance) / winChance;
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
