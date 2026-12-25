/**
 * Settles the hand orders and the default profile's calibration together, then writes every
 * table made from them (docs/plans/opponent-model.md, parts 1 and 3). The orders are scored with
 * a policy trained on the calibrated default's ranges, and the calibration cuts its ranges from
 * the orders, so each waits on the other: this runs scripts/orders.ts and scripts/calibrate.ts
 * in turns until the orders were made from the training ranges the calibration then measures,
 * and then scripts/calls.ts and scripts/after-flop.ts, and last the multiway band error gate
 * (scripts/multiway-gate.ts) on the policies just trained.
 *
 *   npx tsx scripts/opponents.ts
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { fingerprint, ordersInputs, type ReferenceProfile } from '../src/opponents/math/afterFlop';

const MATH = join(__dirname, '../src/opponents/math');
const ROUNDS = 6;

const run = (script: string) =>
  execFileSync('npx', ['tsx', join(__dirname, script)], { stdio: 'inherit' });
const read = <T>(file: string) => JSON.parse(readFileSync(join(MATH, file), 'utf8')) as T;

/** Whether orders.json was made from the training ranges calibration.json holds. */
const settled = () =>
  read<{ fingerprint: string }>('orders.json').fingerprint ===
  fingerprint(ordersInputs(read<{ training: ReferenceProfile }>('calibration.json').training));

function main() {
  let round = 0;
  for (; round < ROUNDS; round++) {
    run('orders.ts');
    const { settled: how } = read<{ settled: string }>('orders.json');
    if (how === 'ran out of rounds') throw new Error('scripts/orders.ts did not settle the orders');
    run('calibrate.ts');
    console.error(`Round ${round + 1}: training ranges ${settled() ? 'settled' : 'moved'}`);
    if (settled()) break;
  }
  if (round === ROUNDS)
    throw new Error(`orders and calibration did not settle in ${ROUNDS} rounds`);
  run('calls.ts');
  run('after-flop.ts');
  run('multiway-gate.ts');
}

main();
