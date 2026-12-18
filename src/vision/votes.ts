import { sameCard, type Card } from '../hands/cards';
import type { CardRead, CardSighting } from './reader';

/** How many of the latest frames must see a card before it counts as read. */
export interface VoteRule {
  readonly frames: number;
  readonly needed: number;
}

/**
 * Three of the last five looks. One look is right about 89% of the time on a close card;
 * agreeing looks drown out a misread, which rarely repeats.
 */
export const DEFAULT_VOTE: VoteRule = { frames: 5, needed: 3 };

/**
 * Turns frame-by-frame sightings into steady reads: a card is read once it shows up in enough
 * of the latest frames, and then only once.
 */
export class CardVotes {
  private readonly recent: (readonly Card[])[] = [];
  private readonly read: Card[] = [];

  constructor(private readonly rule: VoteRule = DEFAULT_VOTE) {}

  /** Adds one frame's sightings; returns the cards this frame made steady, in sighting order. */
  add(sightings: readonly CardSighting[]): CardRead[] {
    this.recent.push(sightings.map((s) => s.card));
    if (this.recent.length > this.rule.frames) this.recent.shift();
    const reads: CardRead[] = [];
    for (const { card } of sightings) {
      if (this.read.some((done) => sameCard(done, card))) continue;
      const seen = this.recent.filter((frame) => frame.some((c) => sameCard(c, card))).length;
      if (seen < this.rule.needed) continue;
      this.read.push(card);
      reads.push({ card, confidence: seen / this.recent.length });
    }
    return reads;
  }
}
