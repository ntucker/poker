import { handName, type Hand } from '../cards';
import type { PlayerCount } from '../../players/players';
import data from './win-share.json';

/** How many deals the simulation played for each hand at each table size. */
export const SIMULATED_DEALS = data.trials;

const shares: Readonly<Record<string, readonly number[]>> = data.hands;

/**
 * The share of the pot `hand` wins all-in at a table of `players`, from the
 * simulation stored in win-share.json (scripts/win-share.ts writes it). Even
 * odds are 1 / players.
 */
export function winRate(hand: Hand, players: PlayerCount): number {
  return shares[handName(hand)]![data.players.indexOf(players)]!;
}
