import { handKey, type Hand } from '../cards';
import { handIndex } from '../holdings';
import data from './headsup.json';

/** How many deals the simulation played for each pair of hands. */
export const SIMULATED_DEALS = data.trials;

/** Each hand's shares, one per hand it faces, in `HANDS` order (`data.against`). */
const shares: Readonly<Record<string, readonly number[]>> = data.hands;

/**
 * The share of the pot `hand` takes all-in heads-up against `against`, a split counted as half,
 * from the simulation stored in headsup.json (scripts/headsup.ts writes it).
 */
export function headsUpShare(hand: Hand, against: Hand): number {
  return shares[handKey(hand)]![handIndex(against)]!;
}
