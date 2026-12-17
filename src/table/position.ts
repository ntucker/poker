import { preflopOrder } from './order';
import { HERO, type Table } from './table';

/** How many players act after the player before the flop. */
export function seatsBehind(table: Table): number {
  const order = preflopOrder(table);
  return order.length - 1 - order.indexOf(HERO);
}
