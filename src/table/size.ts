/**
 * How big a raise is, as the player enters it. Rules compare these buckets and
 * never a number of blinds. Before the flop, which amounts count as small is
 * pre-flop policy; after it, only a street's first raise (its bet) has a size,
 * split at `SMALL_BET_MOST_OF_POT`, and a raise over that bet records only
 * whether it is all-in.
 */
export const RAISE_SIZES = ['small', 'big', 'allIn'] as const;
export type RaiseSize = (typeof RAISE_SIZES)[number];

/** The largest bet after the flop that counts as `small`: this share of the pot before it. */
export const SMALL_BET_MOST_OF_POT = 0.5;

/** `SMALL_BET_MOST_OF_POT` as the bet buttons print it. */
export const SMALL_BET_LINE = `${SMALL_BET_MOST_OF_POT === 0.5 ? '½' : `${SMALL_BET_MOST_OF_POT * 100}%`} pot`;

export function isRaiseSize(value: unknown): value is RaiseSize {
  return RAISE_SIZES.includes(value as RaiseSize);
}
