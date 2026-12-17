/**
 * How big a raise is, as the player enters it. Rules compare these buckets and
 * never a number of blinds; which amounts count as small is pre-flop policy.
 */
export const RAISE_SIZES = ['small', 'big', 'allIn'] as const;
export type RaiseSize = (typeof RAISE_SIZES)[number];

export function isRaiseSize(value: unknown): value is RaiseSize {
  return RAISE_SIZES.includes(value as RaiseSize);
}
