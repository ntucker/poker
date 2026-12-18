import type { PlayerCount } from '../players/players';

/**
 * The game at the player's table, across hands. The player is seat 0, and seat
 * numbers run in the order of play: seat 1 acts after seat 0.
 */
export interface Table {
  /** Players dealt in; seats run 0 to `players - 1`. */
  readonly players: PlayerCount;
  /** The seat with the dealer button. */
  readonly dealer: number;
}

/** The player's own seat. */
export const HERO = 0;

/** Every seat, in seat order. */
export function seatsOf(table: Pick<Table, 'players'>): number[] {
  return Array.from({ length: table.players }, (_, seat) => seat);
}

/** The seat that acts after `seat`. */
export function seatAfter(table: Table, seat: number): number {
  return (seat + 1) % table.players;
}

/** The table for the next hand: the dealer button moves one seat on. */
export function nextHand<T extends Table>(table: T): T {
  return { ...table, dealer: seatAfter(table, table.dealer) };
}

export function isSeat(table: Pick<Table, 'players'>, seat: unknown): seat is number {
  return Number.isInteger(seat) && (seat as number) >= 0 && (seat as number) < table.players;
}
