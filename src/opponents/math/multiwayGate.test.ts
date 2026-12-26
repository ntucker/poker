import { describe, expect, it } from '@jest/globals';

import { changedBeyondNoise, GATE_SETTINGS } from './multiwayGate';

describe('changedBeyondNoise', () => {
  it('counts prices the two answers split on, more than two errors from the direct mean', () => {
    // Answers split from 15% to 35%; 25% is exactly two errors away, so it does not count.
    const [, , fifteen, twenty] = GATE_SETTINGS.prices;
    expect(changedBeyondNoise(0.125, { mean: 0.375, error: 0.0625 })).toEqual([fifteen, twenty]);
  });
});
