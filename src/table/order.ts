import { seatAfter, type Table } from './table';

export interface Blinds {
  readonly small: number;
  readonly big: number;
}

/**
 * Who posts the blinds. With three or more players the small blind is the seat
 * after the dealer and the big blind the seat after that; with two the dealer is
 * the small blind.
 */
export function blindsOf(table: Table): Blinds {
  const small = table.players === 2 ? table.dealer : seatAfter(table, table.dealer);
  return { small, big: seatAfter(table, small) };
}

/** The seat that acts first before the flop: the one after the big blind. */
export function firstToAct(table: Table): number {
  return seatAfter(table, blindsOf(table).big);
}

/** Every seat in the order it first acts before the flop; the big blind is last. */
export function preflopOrder(table: Table): readonly number[] {
  return orderFrom(table, firstToAct(table));
}

/**
 * Every seat in the order it acts after the flop: the seat after the dealer first, the dealer
 * last. Heads-up that puts the big blind first, since the dealer is the small blind.
 */
export function postflopOrder(table: Table): readonly number[] {
  return orderFrom(table, seatAfter(table, table.dealer));
}

/** Every seat once, in the order of play from `first`. */
function orderFrom(table: Table, first: number): readonly number[] {
  return Array.from({ length: table.players }, (_, i) => (first + i) % table.players);
}
