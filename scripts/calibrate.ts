/**
 * Writes src/opponents/math/calibration.json: the default profile's `plays` and `raises`, set so
 * a 9-player table of default players puts chips in 37% of hands and raises 6% (part 1 of
 * docs/plans/opponent-model.md), and the ranges the player's after-flop policy trains on.
 *
 *   npx tsx scripts/calibrate.ts && npx tsx scripts/calls.ts && npx tsx scripts/after-flop.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CALIBRATION,
  calibrationInputs,
  solveCalibration,
  type Calibration,
} from '../src/opponents/math/calibration';
import { fingerprint } from '../src/opponents/math/afterFlop';
import { UNCALIBRATED } from '../src/opponents/profile';
import { loadWorkingTable } from './afterFlopModel';
import { measureProfile, workingPricer } from './profileModel';

const OUT = join(__dirname, '../src/opponents/math');

async function main() {
  const orders = JSON.parse(readFileSync(join(OUT, 'orders.json'), 'utf8')) as {
    fingerprint: string;
  };
  const price = workingPricer(await loadWorkingTable());
  const measure = (plays: number, raises: number) => {
    const { counts } = measureProfile({ ...UNCALIBRATED, plays, raises }, price);
    console.error(
      `plays ${plays.toFixed(4)} raises ${raises.toFixed(4)}: ` +
        `VPIP ${(counts.vpip * 100).toFixed(2)}% PFR ${(counts.pfr * 100).toFixed(2)}%`,
    );
    return counts;
  };
  const solved = solveCalibration(measure, CALIBRATION, {
    plays: CALIBRATION.vpip,
    raises: CALIBRATION.pfr,
  });
  const plays = round(solved.plays);
  const raises = round(solved.raises);
  const { counts } = measureProfile({ ...UNCALIBRATED, plays, raises }, price);
  const reraises = counts.freshReraises;
  const calibration: Calibration & Record<string, unknown> = {
    fingerprint: fingerprint(calibrationInputs(orders.fingerprint)),
    plays,
    raises,
    training: {
      plays,
      raises,
      continues: round(counts.freshContinues),
      reraises: round(reraises),
      callsReraise: round(Math.max(raises * counts.openerCallsReraise, reraises)),
    },
    measured: {
      rounds: solved.rounds,
      vpip: round(counts.vpip),
      pfr: round(counts.pfr),
      callersPerOpen: round(counts.callersPerOpen),
      freshContinues: round(counts.freshContinues),
      freshReraises: round(counts.freshReraises),
      openerCallsReraise: round(counts.openerCallsReraise),
    },
  };
  writeFileSync(join(OUT, 'calibration.json'), JSON.stringify(calibration, null, 2) + '\n');
  console.log(JSON.stringify(calibration, null, 2));
}

const round = (x: number) => Number(x.toFixed(4));

void main();
