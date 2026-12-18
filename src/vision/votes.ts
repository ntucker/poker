import type { Card } from '../hands/cards';
import { holds } from '../hands/exactCards';

/** How many of the latest looks must see a card before it counts as read. */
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
 * Turns the cards each look sees into steady reads: a card is read once it shows up in enough
 * of the latest looks, and then only once.
 */
export class CardVotes {
  private readonly recent: (readonly Card[])[] = [];
  private readonly read: Card[] = [];

  constructor(private readonly rule: VoteRule = DEFAULT_VOTE) {}

  /** Adds one look's cards; returns the cards this look made steady. */
  add(seen: readonly Card[]): Card[] {
    this.recent.push(seen);
    if (this.recent.length > this.rule.frames) this.recent.shift();
    const steady: Card[] = [];
    for (const card of seen) {
      if (holds(this.read, card)) continue;
      if (this.recent.filter((look) => holds(look, card)).length < this.rule.needed) continue;
      this.read.push(card);
      steady.push(card);
    }
    return steady;
  }
}
