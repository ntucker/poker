import type { Card } from '../hands/cards';

/** One card the model found in one look, with its score from 0 to 1. */
export interface CardSighting {
  readonly card: Card;
  readonly score: number;
}

/** A card read steadily enough to use, and how sure the read is, from 0 to 1. */
export interface CardRead {
  readonly card: Card;
  readonly confidence: number;
}
