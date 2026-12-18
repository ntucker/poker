/**
 * Writes src/opponents/math/calls.bin (`callsFile.ts`): each opponent hand's share per flop pot
 * against every range the calibrated default profile presents (part 2 of
 * docs/plans/opponent-model.md), by depth, position and the caller's own after-flop level.
 *
 *   npx tsx scripts/opponents.ts (or this alone, once orders and calibration are settled)
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import { callsTableOf } from '../src/opponents/calls';
import { fingerprint } from '../src/opponents/math/afterFlop';
import { callsInputs } from '../src/opponents/math/calibration';
import { encodeCalls } from '../src/opponents/math/callsFile';
import { DEFAULT_PROFILE } from '../src/opponents/profile';
import { loadWorkingTable } from './afterFlopModel';
import { readCalibration, workingPricer } from './profileModel';

const OUT = join(__dirname, '../src/opponents/math');

async function main() {
  const calibration = readCalibration();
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
