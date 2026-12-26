/**
 * Writes src/opponents/math/calibration.json: the default profile's `plays` and `raises`, set so
 * a 9-player table of default players puts chips in 37% of hands and raises 6% (part 1 of
 * docs/plans/opponent-model.md), and the ranges the player's after-flop policy trains on.
 *
 *   npx tsx scripts/opponents.ts (runs this with scripts/orders.ts until both settle)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CALIBRATION,
  calibrationInputs,
  solveCalibration,
  type Calibration,
} from '../src/opponents/math/calibration';
import { dealsOf, handOfKey, HANDS } from '../src/hands/cards';
import { HAND_OF_HOLDING } from '../src/hands/holdings';
import { fingerprint } from '../src/opponents/math/afterFlop';
import { weightBand } from '../src/opponents/math/multiwayTable';
import { UNCALIBRATED } from '../src/opponents/profile';
import { loadWorkingTable } from './afterFlopModel';
import { measureProfile, workingPricer } from './profileModel';

const OUT = join(__dirname, '../src/opponents/math');

async function main() {
  const orders = JSON.parse(readFileSync(join(OUT, 'orders.json'), 'utf8')) as {
    fingerprint: string;
    orders: Record<string, { order: string[] }>;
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
  const order = orders.orders.default!.order.map(handOfKey);
  const othersCall = weightBand(spreadOverHoldings(counts.othersCallingReraise), order);
  const calibration: Calibration = {
    fingerprint: fingerprint(calibrationInputs(orders.fingerprint)),
    plays,
    raises,
    training: {
      plays,
      raises,
      continues: round(counts.freshContinues),
      reraises: round(reraises),
      callsReraise: round(raises * counts.openerCallsReraise),
      othersCallFrom: round(othersCall.from),
      othersCallTo: round(othersCall.to),
    },
    measured: {
      rounds: solved.rounds,
      vpip: round(counts.vpip),
      pfr: round(counts.pfr),
      callersPerOpen: round(counts.callersPerOpen),
      openerCallsReraise: round(counts.openerCallsReraise),
    },
  };
  writeFileSync(join(OUT, 'calibration.json'), JSON.stringify(calibration, null, 2) + '\n');
  console.log(JSON.stringify(calibration, null, 2));
}

const round = (x: number) => Number(x.toFixed(4));

/** Counts by hand spread evenly over each hand's holdings. */
const spreadOverHoldings = (byHand: Float64Array) =>
  Float64Array.from(HAND_OF_HOLDING, (h) => byHand[h]! / dealsOf(HANDS[h]!));

void main();
