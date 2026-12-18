import type { Card } from '../../hands/cards';
import { dealOf, formatCards, parseCards } from '../../hands/exactCards';
import { showdownOf, type Showdown } from '../range';
import { RIVER_BOARD } from '../river';

/**
 * The player's showdown once the cards make a river deal. Scored from the cards' text, so the
 * React Compiler keeps the score while the cards stay the same: the page builds new card lists
 * on each render, and a change to the pot or the seats shouldn't score the deal again.
 */
export function useShowdown(hole: readonly Card[], board: readonly Card[]): Showdown | undefined {
  return showdownOfCards(formatCards(hole), formatCards(board));
}

function showdownOfCards(hole: string, board: string): Showdown | undefined {
  const deal = dealOf(parseCards(hole), parseCards(board), [RIVER_BOARD]);
  return deal && showdownOf(deal);
}
