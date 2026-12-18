import { describe, expect, it } from '@jest/globals';

import type { PlayerCount } from '../players/players';
import { blindsOf, postflopOrder, preflopOrder } from './order';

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
});

// Every seat's first turn after the flop, for each dealer seat: the seat after the dealer opens.
const POSTFLOP_ORDERS: Record<number, Record<number, number[]>> = {
  2: { 0: [1, 0], 1: [0, 1] },
  3: { 0: [1, 2, 0], 1: [2, 0, 1], 2: [0, 1, 2] },
  9: {
    0: [1, 2, 3, 4, 5, 6, 7, 8, 0],
    4: [5, 6, 7, 8, 0, 1, 2, 3, 4],
    8: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  },
};

describe('betting order after the flop', () => {
  for (const [players, byDealer] of Object.entries(POSTFLOP_ORDERS)) {
    for (const [dealer, order] of Object.entries(byDealer)) {
      it(`${players} players, dealer in seat ${dealer}`, () => {
        const table = { players: Number(players) as PlayerCount, dealer: Number(dealer) };
        expect(postflopOrder(table)).toEqual(order);
      });
    }
  }

  it('heads-up, the big blind acts first and the dealer last', () => {
    const table = { players: 2 as const, dealer: 1 };
    expect(postflopOrder(table)).toEqual([blindsOf(table).big, table.dealer]);
  });
});
