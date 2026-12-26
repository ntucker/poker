import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_PROFILE, topOfOrder } from '../profile';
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

  it('lets the big blind take the blinds when everyone else folds', () => {
    // Everyone raises the top 2% and plays nothing else: tables open when one of the 8 seats
    // before the big blind raises, never when only the big blind would.
    const tight = { ...DEFAULT_PROFILE, plays: 0.02, raises: 0.02, tricky: 0 };
    const tables = 20_000;
    const { opens } = runTable(tight, calls, { players: 9, tables, seed: 3 });
    expect(opens / tables).toBeCloseTo(1 - 0.98 ** 8, 2);
  });

  it('lets the big blind raise a limper', () => {
    // With half of hands played, someone nearly always limps, so the big blind acts too.
    const limpy = { ...DEFAULT_PROFILE, plays: 0.5, raises: 0.02, tricky: 0 };
    const tables = 20_000;
    const { opens } = runTable(limpy, calls, { players: 9, tables, seed: 3 });
    expect(opens / tables).toBeCloseTo(1 - 0.98 ** 9, 2);
  });

  it('deals the same cards whatever the players do with them', () => {
    // Who opens is decided by the cards alone here: whole hands raise or limp, never part of one.
    const whole = (near: number) => {
      for (let deals = Math.round(near * 1326); ; deals++) {
        const top = topOfOrder(DEFAULT_PROFILE, deals / 1326);
        if (top.every((t) => t === 0 || t === 1)) return deals / 1326;
      }
    };
    const opensByCards = { ...DEFAULT_PROFILE, positional: 0, tricky: 0, plays: whole(0.3) };
    const profile = { ...opensByCards, raises: whole(0.03) };
    // The answers differ, and they draw from the same seed differently.
    const other = { ...profile, sticky: 0, gives: profile.gives * 3, reraises: 0.5 };
    expect(runTable(other, calls, run).opens).toBe(runTable(profile, calls, run).opens);
  });

  it('plays the default near its calibrated totals', () => {
    const counts = runTable(DEFAULT_PROFILE, calls, run);
    expect(counts.vpip).toBeGreaterThan(0.33);
    expect(counts.vpip).toBeLessThan(0.41);
    expect(counts.pfr).toBeGreaterThan(0.045);
    expect(counts.pfr).toBeLessThan(0.075);
  });
});
