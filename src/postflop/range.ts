import { DECK, type Card } from '../hands/cards';
import { holds, type Deal } from '../hands/exactCards';
import { add, cardNumber, dealt, scoreOf } from '../hands/math/evaluate';
import type { BluffsBigLevel } from '../opponents/traits';

/*
 * Policy: how a player who bets big on the last card is assumed to hold. These are the planner's
 * opinions, not measurements, and are listed in the PR that added them for the owner to judge.
 * A computed opponent model is planned to replace them.
 */

/** The bettor's value bets: this share of the holdings the seen cards allow, strongest first. */
export const VALUE_SHARE = 0.3;
/** The holdings a bluff comes from: this share of them, weakest first. */
export const BLUFF_POOL = 0.3;
/** How much of the bettor's betting range is bluffs, by how often they bluff when betting big. */
export const BLUFF_SHARE: Readonly<Record<BluffsBigLevel, number>> = {
  rarely: 0.1,
  sometimes: 0.22,
  often: 0.4,
};
/** Past this many calls a pot is too long a price to count on: the answer is fold. */
export const MAX_MULTIPLE = 20;

/**
 * How the player's hand fares at showdown against each part of the bettor's range: the share of
 * those holdings it beats, a tie counting half.
 */
export interface Showdown {
  readonly vsValue: number;
  readonly vsBluffs: number;
}

/**
 * The player's hand on a full board against every two cards the bettor can hold (990 with seven
 * cards seen), split into the value and bluff parts of the range.
 */
export function showdownOf({ hole, board }: Deal): Showdown {
  const score = scorer(board);
  return showdownAgainst(
    score(cardNumber(hole[0]), cardNumber(hole[1])),
    holdingScores(board, [...hole, ...board]),
  );
}

/** Scores two more cards with `board`, which is dealt once. */
function scorer(board: readonly Card[]): (a: number, b: number) => number {
  const boardHand = dealt();
  for (const card of board) add(boardHand, cardNumber(card));
  return (a, b) => {
    const hand = boardHand.slice();
    add(hand, a);
    add(hand, b);
    return scoreOf(hand);
  };
}

/** The score on `board` of every two cards not among `seen`, strongest first. */
export function holdingScores(board: readonly Card[], seen: readonly Card[]): readonly number[] {
  const score = scorer(board);
  const unseen = DECK.filter((card) => !holds(seen, card)).map(cardNumber);
  const scores: number[] = [];
  for (let i = 0; i < unseen.length; i++) {
    for (let j = i + 1; j < unseen.length; j++) scores.push(score(unseen[i]!, unseen[j]!));
  }
  return scores.sort((a, b) => b - a);
}

/**
 * A hand scoring `mine` against holdings scored `theirs`, strongest first. Holdings that tie
 * score the same against the player, so which side of a cut a tie lands on changes nothing.
 */
export function showdownAgainst(mine: number, theirs: readonly number[]): Showdown {
  const share = (scores: readonly number[]) =>
    scores.reduce((won, score) => won + (mine > score ? 1 : mine === score ? 0.5 : 0), 0) /
    scores.length;
  return {
    vsValue: share(theirs.slice(0, Math.round(theirs.length * VALUE_SHARE))),
    vsBluffs: share(theirs.slice(-Math.round(theirs.length * BLUFF_POOL))),
  };
}

/** The share of the time a call wins against a bettor who bluffs at `level`. */
export function winChanceAgainst(showdown: Showdown, level: BluffsBigLevel): number {
  const bluffs = BLUFF_SHARE[level];
  return (1 - bluffs) * showdown.vsValue + bluffs * showdown.vsBluffs;
}
