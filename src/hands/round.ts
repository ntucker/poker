import { dealTwo, handOfCards, type Card } from './cards';
import { kindOf } from './categorize';
import type { PlayerCount } from '../players/players';
import type { Tier } from './tiers';

/** Hands in one practice round. */
export const ROUND_LENGTH = 20;

/** One answered hand, kept to explain it after the next is dealt. */
export interface Answered {
  readonly cards: readonly [Card, Card];
  readonly guess: Tier;
  readonly answer: Tier;
  /** The table size it was graded for, so changing it later can't contradict the grade. */
  readonly players: PlayerCount;
}

/** A practice round: the hand on the table, the one just answered, and the score so far. */
export interface Round {
  readonly cards: readonly [Card, Card];
  /** Hands answered so far; the round is over at ROUND_LENGTH. */
  readonly played: number;
  readonly right: number;
  readonly streak: number;
  readonly last: Answered | undefined;
}

export function newRound(random?: () => number): Round {
  return { cards: dealTwo(random), played: 0, right: 0, streak: 0, last: undefined };
}

export function isOver(round: Round): boolean {
  return round.played >= ROUND_LENGTH;
}

/** The round after answering the hand on the table; the next hand is dealt at once. */
export function answer(
  round: Round,
  guess: Tier,
  correct: Tier,
  players: PlayerCount,
  random?: () => number,
): Round {
  const right = guess === correct;
  return {
    cards: dealTwo(random),
    played: round.played + 1,
    right: round.right + (right ? 1 : 0),
    streak: right ? round.streak + 1 : 0,
    last: { cards: round.cards, guess, answer: correct, players },
  };
}

/** The kind of hand on the table, for the practice record. */
export function kindOnTable(round: Round): string {
  return kindOf(handOfCards(...round.cards)).id;
}
