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
  const order = [firstToAct(table)];
  while (order.length < table.players) order.push(seatAfter(table, order[order.length - 1]!));
  return order;
}
