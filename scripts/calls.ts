/**
 * Writes src/opponents/math/calls.bin (`callsFile.ts`): each opponent hand's share per flop pot
 * against every range the calibrated default profile presents (part 2 of
 * docs/plans/opponent-model.md), by depth, position and the caller's own after-flop level.
 *
 *   npx tsx scripts/calibrate.ts && npx tsx scripts/calls.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import { callsTableOf } from '../src/opponents/calls';
import { fingerprint } from '../src/opponents/math/afterFlop';
import { callsInputs, calibrationInputs } from '../src/opponents/math/calibration';
import { encodeCalls } from '../src/opponents/math/callsFile';
import { DEFAULT_PROFILE } from '../src/opponents/profile';
import { loadWorkingTable } from './afterFlopModel';
import { workingPricer } from './profileModel';

const OUT = join(__dirname, '../src/opponents/math');

async function main() {
  const read = (file: string) =>
    JSON.parse(readFileSync(join(OUT, file), 'utf8')) as { fingerprint: string };
  const calibration = read('calibration.json');
  if (calibration.fingerprint !== fingerprint(calibrationInputs(read('orders.json').fingerprint))) {
    throw new Error('calibration.json is stale: run scripts/calibrate.ts first');
  }
  const price = workingPricer(await loadWorkingTable());
  const table = callsTableOf(
    DEFAULT_PROFILE,
    price,
    fingerprint(callsInputs(calibration.fingerprint, DEFAULT_PROFILE)),
  );
  const bytes = encodeCalls(table);
  writeFileSync(join(OUT, 'calls.bin'), bytes);
  console.log(
    `Wrote calls.bin: ${table.ranges.length} ranges, ${bytes.length} bytes, ` +
      `${gzipSync(bytes, { level: 9 }).length} gzipped`,
  );
}

void main();
