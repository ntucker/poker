import { describe, expect, it } from '@jest/globals';

import { seatsBefore, seatsBehind } from './position';

describe('seats behind the player', () => {
  it('counts the players who act after the player', () => {
    expect(seatsBehind({ players: 9, dealer: 0 })).toBe(2); // the player is on the button
    expect(seatsBehind({ players: 9, dealer: 6 })).toBe(8); // first to act
    expect(seatsBehind({ players: 9, dealer: 7 })).toBe(0); // big blind
    expect(seatsBehind({ players: 2, dealer: 0 })).toBe(1);
    expect(seatsBehind({ players: 2, dealer: 1 })).toBe(0);
  });
});

describe('seats before the player', () => {
  it('lists the seats that act before the player, in order', () => {
    expect(seatsBefore({ players: 9, dealer: 0 })).toEqual([3, 4, 5, 6, 7, 8]);
    expect(seatsBefore({ players: 9, dealer: 6 })).toEqual([]);
    expect(seatsBefore({ players: 3, dealer: 1 })).toEqual([1, 2]); // the player is the big blind
  });
});
