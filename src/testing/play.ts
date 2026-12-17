import { act, NEW_HAND, type HandState, type Move } from '../table/hand';
import type { Table } from '../table/table';

/** The hand after `moves`, each made by the seat whose turn it is. For tests. */
export function play(table: Table, ...moves: Move[]): HandState {
  return moves.reduce((hand, move) => act(hand, table, move), NEW_HAND);
}
