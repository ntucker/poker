import { describe, expect, it } from '@jest/globals';

import { reseat, type Dealt } from './multiwayDeals';

describe('reseat', () => {
  const opener = { from: 0, to: 0.07 };
  const others = { from: 0.02, to: 0.34 };
  const reraiser = { from: 0, to: 0.006 };
  // The player, then two opponents: dealt with the player on the opener's band.
  const drawn = [opener, others, reraiser];
  const dealt: Dealt = { holdings: Int32Array.from([10, 20, 30]), turn: 40, river: 41, seed: 7 };

  it('moves each holding to the seat that holds its band, keeping the board', () => {
    const seated = reseat(dealt, drawn, [others, opener, reraiser]);
    expect(Array.from(seated.holdings)).toEqual([20, 10, 30]);
    expect({ ...seated, holdings: undefined }).toEqual({ ...dealt, holdings: undefined });
  });

  it('gives the same deal under every seating, only reordered', () => {
    expect(Array.from(reseat(dealt, drawn, drawn).holdings)).toEqual([10, 20, 30]);
    const repeated = [opener, others, others, reraiser];
    const four: Dealt = { ...dealt, holdings: Int32Array.from([10, 20, 21, 30]) };
    expect(Array.from(reseat(four, repeated, [others, others, opener, reraiser]).holdings)).toEqual(
      [20, 21, 10, 30],
    );
  });

  it('refuses bands that are not a reordering of the drawn ones', () => {
    expect(() => reseat(dealt, drawn, [others, others, reraiser])).toThrow('reorder');
  });
});
