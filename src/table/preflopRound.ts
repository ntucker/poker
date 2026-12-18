/**
 * The round before the flop, read as if no street came after it: what the walk on screen and
 * `PokerTable` show until they walk on to the flop (piece B of `docs/plans/after-flop.md`, which
 * moves them to the street-aware functions of `./hand` and deletes this file).
 */
import { preflopTurn, type HandState, type SeatAction } from './hand';
import { blindsOf } from './order';
import type { Table } from './table';

/** The seat whose turn it is before the flop, or `undefined` once that round is over. */
export function nextToAct(hand: HandState, table: Table): number | undefined {
  return preflopTurn(hand, table)?.seat;
}

/** Each seat's latest action before the flop; a seat that hasn't acted is missing. */
export function latestActions(hand: HandState): ReadonlyMap<number, SeatAction> {
  return new Map(hand.stages.preflop.map((action) => [action.seat, action]));
}

/** The latest raise before the flop, or `undefined` while nobody has raised. */
export function lastRaise(hand: HandState): SeatAction | undefined {
  return hand.stages.preflop.findLast((action) => action.kind === 'raise');
}

/**
 * Whether the seat whose turn it is owes nothing to stay in: the big blind when nobody has
 * raised, whose call is a check. False once no seat has a turn.
 */
export function canCheck(hand: HandState, table: Table): boolean {
  const turn = preflopTurn(hand, table);
  return turn !== undefined && !turn.owes;
}

/**
 * The seat whose call is a check: the big blind while nobody has raised, since it owes
 * nothing. `undefined` once someone has raised, when no seat's call is a check.
 */
export function checkSeat(hand: HandState, table: Table): number | undefined {
  return lastRaise(hand) ? undefined : blindsOf(table).big;
}
