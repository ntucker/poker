import { describe, expect, it } from '@jest/globals';

import type { PlayerCount } from '../players/players';
import { blindsOf, preflopOrder } from './order';
import { seatsBehind } from './position';
import { nextHand } from './table';

// Every seat's first turn before the flop, for each dealer seat.
const ORDERS: Record<number, Record<number, number[]>> = {
  2: { 0: [0, 1], 1: [1, 0] },
  3: { 0: [0, 1, 2], 1: [1, 2, 0], 2: [2, 0, 1] },
  9: {
    0: [3, 4, 5, 6, 7, 8, 0, 1, 2],
    1: [4, 5, 6, 7, 8, 0, 1, 2, 3],
    6: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    8: [2, 3, 4, 5, 6, 7, 8, 0, 1],
  },
};

describe('betting order before the flop', () => {
  for (const [players, byDealer] of Object.entries(ORDERS)) {
    for (const [dealer, order] of Object.entries(byDealer)) {
      it(`${players} players, dealer in seat ${dealer}`, () => {
        const table = { players: Number(players) as PlayerCount, dealer: Number(dealer) };
        expect(preflopOrder(table)).toEqual(order);
        // The big blind acts last and the small blind just before it.
        expect(blindsOf(table)).toEqual({ small: order.at(-2), big: order.at(-1) });
      });
    }
  }

  it('heads-up, the dealer is the small blind and acts first', () => {
    const table = { players: 2 as const, dealer: 1 };
    expect(blindsOf(table)).toEqual({ small: 1, big: 0 });
    expect(preflopOrder(table)[0]).toBe(1);
  });

  it('counts the players who act after the player', () => {
    expect(seatsBehind({ players: 9, dealer: 0 })).toBe(2); // the player is on the button
    expect(seatsBehind({ players: 9, dealer: 6 })).toBe(8); // first to act
    expect(seatsBehind({ players: 9, dealer: 7 })).toBe(0); // big blind
    expect(seatsBehind({ players: 2, dealer: 0 })).toBe(1);
    expect(seatsBehind({ players: 2, dealer: 1 })).toBe(0);
  });

  it('moves the dealer button one seat on each hand', () => {
    expect(nextHand({ players: 3, dealer: 1 })).toEqual({ players: 3, dealer: 2 });
    expect(nextHand({ players: 3, dealer: 2 })).toEqual({ players: 3, dealer: 0 });
  });
});
