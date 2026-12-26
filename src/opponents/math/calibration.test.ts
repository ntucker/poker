import { describe, expect, it } from '@jest/globals';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { handOfKey } from '../../hands/cards';
import { UNCALIBRATED } from '../profile';
import calibration from './calibration.json';
import { CALIBRATION, measuredProfile, solveCalibration } from './calibration';
import { decodeCalls } from './callsFile';
import orders from './orders.json';
import { runTable } from './tableSim';

describe('solveCalibration', () => {
  it('finds the settings that give the target totals', () => {
    // A table where VPIP and PFR move with both settings, as the real one does.
    const measure = (plays: number, raises: number) => ({
      vpip: 0.8 * plays - 0.3 * raises,
      pfr: 0.1 * plays + 0.7 * raises,
    });
    const target = { vpip: 0.37, pfr: 0.06, tolerance: 1e-9 };
    const found = solveCalibration(measure, target, { plays: 0.37, raises: 0.06 });
    expect(measure(found.plays, found.raises).vpip).toBeCloseTo(0.37, 9);
    expect(measure(found.plays, found.raises).pfr).toBeCloseTo(0.06, 9);
  });

  it('says so when it cannot reach the target', () => {
    const flat = () => ({ vpip: 0.5, pfr: 0.5 });
    expect(() =>
      solveCalibration(
        flat,
        { vpip: 0.37, pfr: 0.06, tolerance: 1e-6 },
        { plays: 0.4, raises: 0.1 },
      ),
    ).toThrow();
  });
});

describe('calibration.json', () => {
  it('reached the published totals', () => {
    expect(Math.abs(calibration.measured.vpip - CALIBRATION.vpip)).toBeLessThanOrEqual(
      CALIBRATION.tolerance,
    );
    expect(Math.abs(calibration.measured.pfr - CALIBRATION.pfr)).toBeLessThanOrEqual(
      CALIBRATION.tolerance,
    );
  });

  it('trains the after-flop policy on its own settings', () => {
    expect(calibration.training.plays).toBe(calibration.plays);
    expect(calibration.training.raises).toBe(calibration.raises);
  });

  it('is what the calibrated table counts with the shipped calls', () => {
    // A change to the table, the profile, the presented ranges or the cuts, made without
    // rerunning scripts/opponents.ts, fails here.
    const { plays, raises } = calibration;
    const calls = decodeCalls(new Uint8Array(readFileSync(join(__dirname, 'calls.bin'))));
    const counts = runTable({ ...UNCALIBRATED, plays, raises }, calls, CALIBRATION);
    const order = orders.orders.default.order.map(handOfKey);
    const { training, measured } = measuredProfile(counts, { plays, raises }, order);
    // calls.bin stores shares to 16 bits, a little coarser than the table calibration priced:
    // rates move by under 2e-4, and the 10% and 90% weight points of a band, which sit in thin
    // tails, by up to 2e-3.
    const BAND_EDGES = ['callsFrom', 'callsTo', 'othersCallFrom', 'othersCallTo'];
    const near = (got: Record<string, number>, stored: Record<string, number>) =>
      Object.entries(got).forEach(([name, value]) => {
        const bound = BAND_EDGES.includes(name) ? 2e-3 : 2e-4;
        expect([name, Math.abs(value - stored[name]!) <= bound]).toEqual([name, true]);
      });
    near({ ...training }, calibration.training);
    near({ ...measured }, calibration.measured);
  });
});
