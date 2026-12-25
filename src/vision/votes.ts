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
 * Turns the cards each look sees into steady reads: a card is steady while it shows up in enough
 * of the latest looks. Every look reports the cards steady in it, so a card the page couldn't
 * take when it first became steady (its slot wasn't free yet) is offered again; the page leaves
 * out the ones it already has.
 */
export class CardVotes {
  private readonly recent: (readonly Card[])[] = [];

  constructor(private readonly rule: VoteRule = DEFAULT_VOTE) {}

  /** Adds one look's cards; returns the cards in it that are steady, each once. */
  add(seen: readonly Card[]): Card[] {
    this.recent.push(seen);
    if (this.recent.length > this.rule.frames) this.recent.shift();
    const steady: Card[] = [];
    for (const card of seen) {
      if (holds(steady, card)) continue;
      if (this.recent.filter((look) => holds(look, card)).length < this.rule.needed) continue;
      steady.push(card);
    }
    return steady;
  }
}
