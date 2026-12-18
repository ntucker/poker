import { describe, expect, it } from '@jest/globals';

import type { Card } from '../hands/cards';
import { CardVotes } from './votes';

const ACE: Card = { rank: 'A', suit: 's' };
const NINE: Card = { rank: '9', suit: 'h' };
const SIX: Card = { rank: '6', suit: 'h' };

const frame = (...cards: Card[]) => cards.map((card) => ({ card, score: 0.8 }));

describe('CardVotes', () => {
  it('reads a card once enough of the latest frames see it', () => {
    const votes = new CardVotes({ frames: 4, needed: 3 });
    expect(votes.add(frame(ACE))).toEqual([]);
    expect(votes.add(frame())).toEqual([]);
    expect(votes.add(frame(ACE))).toEqual([]);
    expect(votes.add(frame(ACE))).toEqual([{ card: ACE, confidence: 0.75 }]);
  });

  it('reads each card only once', () => {
    const votes = new CardVotes({ frames: 2, needed: 2 });
    votes.add(frame(ACE));
    expect(votes.add(frame(ACE))).toHaveLength(1);
    expect(votes.add(frame(ACE))).toEqual([]);
  });

  it('ignores a misread that does not repeat', () => {
    const votes = new CardVotes({ frames: 5, needed: 3 });
    const reads = [frame(SIX), frame(NINE), frame(SIX), frame(SIX)].flatMap((f) => votes.add(f));
    expect(reads.map((r) => r.card)).toEqual([SIX]);
  });

  it('forgets sightings older than the window', () => {
    const votes = new CardVotes({ frames: 2, needed: 2 });
    votes.add(frame(ACE));
    votes.add(frame());
    expect(votes.add(frame(ACE))).toEqual([]);
  });
});
