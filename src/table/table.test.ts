import { describe, expect, it } from '@jest/globals';

import { nextHand } from './table';

describe('the table', () => {
  it('moves the dealer button one seat on each hand', () => {
    expect(nextHand({ players: 3, dealer: 1 })).toEqual({ players: 3, dealer: 2 });
    expect(nextHand({ players: 3, dealer: 2 })).toEqual({ players: 3, dealer: 0 });
  });
});
