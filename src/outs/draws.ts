import { choose } from '../hands/math/odds';
import { multipleNeeded } from './price';

/** Cards the player can't see on the flop: 52 less two hole cards and three board cards. */
export const FLOP_UNSEEN = 47;
/** Cards the player can't see on the turn. */
export const TURN_UNSEEN = 46;

/** A draw one card short of a straight or flush, by how many unseen cards complete it. */
export interface Draw {
  readonly id: DrawId;
  readonly outs: number;
}

export const DRAWS = [
  { id: 'inside-straight', outs: 4 },
  // Both hole cards higher than the board: three of each rank left to pair them.
  { id: 'two-overcards', outs: 6 },
  { id: 'open-ended', outs: 8 },
  { id: 'flush', outs: 9 },
  { id: 'flush-inside', outs: 12 },
  { id: 'flush-open-ended', outs: 15 },
] as const satisfies readonly { id: string; outs: number }[];

export type DrawId = (typeof DRAWS)[number]['id'];

export function drawOf(id: string | undefined): Draw | undefined {
  return DRAWS.find((draw) => draw.id === id);
}

/**
 * The pot multiple to learn for a draw, rounded from integers so float error can't move it:
 * (unseen - outs) / outs, the multiple a call on the next card needs. Words say "about".
 */
export function shownMultiple(outs: number, unseen = FLOP_UNSEEN): number {
  return Math.round((unseen - outs) / outs);
}

/**
 * The pot multiple that is enough when the player expects to win one more bet the size of the
 * call after hitting: the call then wins that bet as well as the pot.
 */
export function oneShortMultiple(outs: number): number {
  return shownMultiple(outs) - 1;
}

/** The exact pot multiple an all-in call on the flop needs: it sees both the turn and the river. */
export function allInExact(outs: number): number {
  const missBoth = choose(FLOP_UNSEEN - outs, 2) / choose(FLOP_UNSEEN, 2);
  return multipleNeeded(1 - missBoth);
}

/**
 * The all-in multiple as it is shown: from 2 up rounded like `shownMultiple`; under 2 rounded
 * up to one decimal, since a pot of 1.1 times the call does not pay an exact 1.22; and `any`
 * at 1 or less, since the pot always holds at least the call.
 */
export function allInShown(outs: number): number | 'any' {
  const exact = allInExact(outs);
  if (exact >= 2) return Math.round(exact);
  const up = Math.ceil(exact * 10) / 10;
  return up <= 1 ? 'any' : up;
}
