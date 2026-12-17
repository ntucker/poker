import { describe, expect, it } from '@jest/globals';

import { seatsBehind } from './position';

describe('seats behind the player', () => {
  it('counts the players who act after the player', () => {
    expect(seatsBehind({ players: 9, dealer: 0 })).toBe(2); // the player is on the button
    expect(seatsBehind({ players: 9, dealer: 6 })).toBe(8); // first to act
    expect(seatsBehind({ players: 9, dealer: 7 })).toBe(0); // big blind
    expect(seatsBehind({ players: 2, dealer: 0 })).toBe(1);
    expect(seatsBehind({ players: 2, dealer: 1 })).toBe(0);
  });
});
