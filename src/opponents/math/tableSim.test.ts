import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_PROFILE } from '../profile';
import { decodeCalls } from './callsFile';
import { runTable } from './tableSim';

const calls = decodeCalls(readFileSync(join(__dirname, 'calls.bin')));
const run = { players: 9, tables: 3000, seed: 7 };

describe('runTable', () => {
  it('deals the same table from the same seed', () => {
    expect(runTable(DEFAULT_PROFILE, calls, run)).toEqual(runTable(DEFAULT_PROFILE, calls, run));
  });

  it('counts nothing at a table where everyone folds', () => {
    const folds = { ...DEFAULT_PROFILE, plays: 0, raises: 0, tricky: 0 };
    const counts = runTable(folds, calls, run);
    expect(counts.vpip).toBe(0);
    expect(counts.pfr).toBe(0);
    expect(counts.opens).toBe(0);
  });

  it('counts the first seat raising every hand and the rest folding to it', () => {
    // Everyone raises everything unraised and continues with nothing outside `plays` = 100%,
    // so with `sticky` 0 and a price nobody takes, only the first seat plays.
    const raisesAll = {
      ...DEFAULT_PROFILE,
      plays: 1,
      raises: 1,
      tricky: 0,
      sticky: 0,
      gives: -1e6,
    };
    const counts = runTable(raisesAll, calls, run);
    expect(counts.opens).toBe(run.tables);
    expect(counts.pfr).toBeCloseTo(1 / 9, 12);
    expect(counts.vpip).toBeCloseTo(1 / 9, 12);
    expect(counts.callersPerOpen).toBe(0);
  });

  it('plays the default near its calibrated totals', () => {
    const counts = runTable(DEFAULT_PROFILE, calls, run);
    expect(counts.vpip).toBeGreaterThan(0.33);
    expect(counts.vpip).toBeLessThan(0.41);
    expect(counts.pfr).toBeGreaterThan(0.045);
    expect(counts.pfr).toBeLessThan(0.075);
  });
});
