import { describe, expect, it } from '@jest/globals';

import calibration from './calibration.json';
import { CALIBRATION, solveCalibration } from './calibration';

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
});
