import { describe, expect, it } from '@jest/globals';

import type { Card } from '../hands/cards';
import { CardVotes } from './votes';

const ACE: Card = { rank: 'A', suit: 's' };
const NINE: Card = { rank: '9', suit: 'h' };
const SIX: Card = { rank: '6', suit: 'h' };

describe('CardVotes', () => {
  it('reads a card once enough of the latest looks see it', () => {
    const votes = new CardVotes({ frames: 4, needed: 3 });
    expect(votes.add([ACE])).toEqual([]);
    expect(votes.add([])).toEqual([]);
    expect(votes.add([ACE])).toEqual([]);
    expect(votes.add([ACE])).toEqual([ACE]);
  });

  it('reports a card again with each look while it stays steady', () => {
    const votes = new CardVotes({ frames: 2, needed: 2 });
    votes.add([ACE]);
    expect(votes.add([ACE])).toEqual([ACE]);
    expect(votes.add([ACE])).toEqual([ACE]);
    expect(votes.add([])).toEqual([]);
  });

  it('reports a card once even when one look sees it twice', () => {
    const votes = new CardVotes({ frames: 1, needed: 1 });
    expect(votes.add([ACE, ACE])).toEqual([ACE]);
  });

  it('ignores a misread that does not repeat', () => {
    const votes = new CardVotes({ frames: 5, needed: 3 });
    const reads = [[SIX], [NINE], [SIX], [SIX]].flatMap((look) => votes.add(look));
    expect(reads).toEqual([SIX]);
  });

  it('forgets looks older than the window', () => {
    const votes = new CardVotes({ frames: 2, needed: 2 });
    votes.add([ACE]);
    votes.add([]);
    expect(votes.add([ACE])).toEqual([]);
  });
});
