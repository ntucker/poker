import { choose } from '../hands/math/odds';

/** Cards the player can't see on the flop: 52 less two hole cards and three board cards. */
export const FLOP_UNSEEN = 47;
/** Cards the player can't see on the turn. */
export const TURN_UNSEEN = 46;

/** Cards the player can't see with `boardCards` on the board: 47 on the flop, 46 on the turn. */
export function unseenWith(boardCards: number): number {
  return FLOP_UNSEEN + 3 - boardCards;
}

/**
 * A multiple rounded up to the tenth, so words built on it never promise a call the exact rule
 * folds. The guard keeps float error in an exact tenth (3.0000000004) from rounding it up.
 */
export function upToTenth(multiple: number): number {
  return Math.ceil(multiple * 10 - 1e-9) / 10;
}

/** Draws one card short of a straight or flush, by how many unseen cards complete each. */
export const DRAWS = [
  { id: 'inside-straight', outs: 4 },
  // Both hole cards higher than the board: three of each rank left to pair them.
  { id: 'two-overcards', outs: 6 },
  { id: 'open-ended', outs: 8 },
  { id: 'flush', outs: 9 },
  { id: 'flush-inside', outs: 12 },
  { id: 'flush-open-ended', outs: 15 },
] as const satisfies readonly { id: string; outs: number }[];

export type Draw = (typeof DRAWS)[number];
export type DrawId = Draw['id'];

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

/** How many cards a call sees: the next one, or both the turn and the river (an all-in call). */
export type CardsSeen = 1 | 2;

/**
 * The deals a call wins and loses with `winning` of the `unseen` cards winning, counted whole so
 * an exact break-even stays exact: next card, one per card; both cards, one per pair of them.
 */
export function outcomes(winning: number, unseen: number, cards: CardsSeen) {
  if (cards === 1) return { wins: winning, losses: unseen - winning };
  const losses = choose(unseen - winning, 2);
  return { wins: choose(unseen, 2) - losses, losses };
}

/**
 * The cards a call is priced on: both only when it is known to see both. A call that may see one
 * or both (`either`) is priced on the next card, which every call sees.
 */
export function pricedCards(cards: CardsSeen | 'either' | undefined): CardsSeen {
  return cards === 2 ? 2 : 1;
}

/** The pot multiple at which a call on `cards` cards with `outs` outs breaks even. */
export function neededFor(outs: number, unseen: number, cards: CardsSeen = 1): number {
  const { wins, losses } = outcomes(outs, unseen, cards);
  return losses / wins;
}

/** The exact pot multiple an all-in call on the flop needs: it sees both the turn and the river. */
export function allInExact(outs: number): number {
  return neededFor(outs, FLOP_UNSEEN, 2);
}

/**
 * The all-in multiple as it is shown: from 2 up rounded like `shownMultiple`; under 2 rounded
 * up to one decimal, since a pot of 1.1 times the call does not pay an exact 1.22; and `any`
 * at 1 or less, since the pot always holds at least the call.
 */
export function allInShown(outs: number): number | 'any' {
  const exact = allInExact(outs);
  if (exact >= 2) return Math.round(exact);
  const up = upToTenth(exact);
  return up <= 1 ? 'any' : up;
}
