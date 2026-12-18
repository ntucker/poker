/**
 * What `scripts/calibrate.ts`, `scripts/calls.ts` and the profile report share: pricing a caller
 * hand against a range from the working table (part 3, "Which piece makes which table"), and
 * the calls table and table counts of a candidate profile.
 */
import { handKey, HANDS } from '../src/hands/cards';
import { headsUpShare } from '../src/hands/math/headsUp';
import {
  CALL_VALUES,
  callValueOffset,
  callsTableOf,
  type CallsTable,
  type RangeValues,
} from '../src/opponents/calls';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CALIBRATION,
  calibrationInputs,
  type Calibration,
} from '../src/opponents/math/calibration';
import { fingerprint, type WorkingTable } from '../src/opponents/math/afterFlop';
import { runTable, type TableCounts } from '../src/opponents/math/tableSim';
import type { PerHand, Profile } from '../src/opponents/profile';
import { pairWeight } from '../src/opponents/range';

/**
 * Every caller hand's values against a range (`RangeValues`): the all-in share from
 * headsup.json, then the working table's games, each averaged over the range's hands by
 * `pairWeight`. The working table's game order is `CALL_VALUES`'s.
 */
export function workingPricer(working: WorkingTable): (range: PerHand) => RangeValues {
  if (CALL_VALUES !== 1 + working.games.length) {
    throw new Error('the working table has another layout');
  }
  // Each pair's values in the layout of `CALL_VALUES`: the all-in share, then each game where
  // `callValueOffset` puts it.
  const offsets = working.games.map(({ level, position, depth }) =>
    callValueOffset(level, position, depth),
  );
  const values = new Float64Array(HANDS.length * HANDS.length * CALL_VALUES);
  HANDS.forEach((caller, c) => {
    HANDS.forEach((raiser, r) => {
      const at = (c * HANDS.length + r) * CALL_VALUES;
      values[at] = headsUpShare(caller, raiser);
      working.values[handKey(caller)]![handKey(raiser)]!.forEach((value, g) => {
        values[at + offsets[g]!] = value;
      });
    });
  });
  return (range) => {
    const out = new Float32Array(HANDS.length * CALL_VALUES);
    HANDS.forEach((_, c) => {
      const sums = new Float64Array(CALL_VALUES);
      let weight = 0;
      HANDS.forEach((_, r) => {
        const w = pairWeight(range, c, r);
        if (w === 0) return;
        weight += w;
        const at = (c * HANDS.length + r) * CALL_VALUES;
        for (let v = 0; v < CALL_VALUES; v++) sums[v]! += w * values[at + v]!;
      });
      for (let v = 0; v < CALL_VALUES; v++) out[c * CALL_VALUES + v] = sums[v]! / weight;
    });
    return out;
  };
}

/** `calibration.json`, checked against its inputs: stale data stops the script. */
export function readCalibration(): Calibration {
  const read = <T>(file: string) => JSON.parse(readFileSync(join(MATH, file), 'utf8')) as T;
  const calibration = read<Calibration>('calibration.json');
  const orders = read<{ fingerprint: string }>('orders.json');
  if (calibration.fingerprint !== fingerprint(calibrationInputs(orders.fingerprint))) {
    throw new Error('calibration.json is stale: run scripts/calibrate.ts first');
  }
  return calibration;
}

const MATH = join(__dirname, '../src/opponents/math');

/** A candidate profile's calls table and its counts at the calibration table. */
export function measureProfile(
  profile: Profile,
  price: (range: PerHand) => RangeValues,
  players: number = CALIBRATION.players,
): { calls: CallsTable; counts: TableCounts } {
  const calls = callsTableOf(profile, price, '');
  const counts = runTable(profile, calls, {
    players,
    tables: CALIBRATION.tables,
    seed: CALIBRATION.seed,
  });
  return { calls, counts };
}
