import { handIndex, handKey, HANDS, type Hand } from '../cards';
import data from './headsup.json';

/** Each hand's shares against the 169 hands, rows and columns both in `HANDS` order. */
const shares: readonly (readonly number[])[] = HANDS.map(
  (hand) => (data.hands as Readonly<Record<string, readonly number[]>>)[handKey(hand)]!,
);

/**
 * The share of the pot `hand` takes all-in heads-up against `against`, a split counted as half,
 * from the simulation stored in headsup.json (scripts/headsup.ts writes it).
 */
export function headsUpShare(hand: Hand, against: Hand): number {
  return shares[handIndex(hand)]![handIndex(against)]!;
}
