/**
 * Cells of the heads-up game (`game.ts`): a deal reduced to what its policies and showdown see,
 * each player's strength on the flop and turn, class on the river, and who wins the showdown.
 */
import { CLASSES, RIVER, STREETS, STRENGTHS, strengthOf } from './strength';

/** Showdown results from the player's side: 0 loses, 1 splits, 2 wins. */
export const RESULTS = 3;
/** Strengths per player on each street: the river has classes only. */
export const STREET_STRENGTHS = [STRENGTHS, STRENGTHS, CLASSES] as const;
/** The strength of a street's strength index: on the river the index is the class. */
export const strengthAt = (street: number, index: number) =>
  street === RIVER ? strengthOf(index, false) : index;

/**
 * The number of cells: both players' flop and turn strengths, river classes, and the result.
 * A cell is laid out flop pair, turn pair, river pair, result, the player's first in each pair.
 */
export const CELLS = cellWidth(-1);

/** How many cell parts follow `street`: later strength pairs times the results. */
export function cellWidth(street: number): number {
  let width = RESULTS;
  for (let later = street + 1; later < STREETS.length; later++)
    width *= STREET_STRENGTHS[later]! ** 2;
  return width;
}

/** The cell of one deal. */
export function cellOf(
  player: readonly [number, number, number],
  opponent: readonly [number, number, number],
  result: number,
): number {
  let cell = 0;
  for (let street = 0; street < STREETS.length; street++) {
    const n = STREET_STRENGTHS[street]!;
    cell = (cell * n + player[street]!) * n + opponent[street]!;
  }
  return cell * RESULTS + result;
}

/** The parts of a cell: each player's strengths by street (class on the river) and the result. */
export function cellParts(cell: number): {
  player: [number, number, number];
  opponent: [number, number, number];
  result: number;
} {
  const result = cell % RESULTS;
  let rest = (cell - result) / RESULTS;
  const player: number[] = [];
  const opponent: number[] = [];
  for (let street = STREETS.length - 1; street >= 0; street--) {
    const n = STREET_STRENGTHS[street]!;
    opponent.unshift(rest % n);
    rest = Math.floor(rest / n);
    player.unshift(rest % n);
    rest = Math.floor(rest / n);
  }
  return {
    player: player as [number, number, number],
    opponent: opponent as [number, number, number],
    result,
  };
}

/**
 * Where a strength pair of `street` starts among a street's values: each pair is followed by
 * `cellWidth(street)` later parts.
 */
export const pairOffset = (street: number, mine: number, theirs: number) =>
  (mine * STREET_STRENGTHS[street]! + theirs) * cellWidth(street);
