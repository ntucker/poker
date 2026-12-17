/**
 * Writes src/hands/math/headsup.json: for each of the 169 starting hands, the share of the pot
 * it takes all-in heads-up against each of the 169, a split counted as half. The app only reads
 * that file.
 *
 *   npx tsx scripts/headsup.ts [trials]
 *
 * Each pair is simulated once, the better-placed hand first in chart order; the other side is
 * 1 minus its share, and a hand against itself is exactly ½. Each pair draws from its own seeded
 * stream, so the same trial count writes the same file however the work is split.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { handKey } from '../src/hands/cards';
import { HANDS } from '../src/hands/holdings';
import { simulateHeadsUp, seededRandom } from '../src/hands/math/simulate';
import { partOf, runParts, trialsArg } from './parts';

const SEED = 20261217;
const DIGITS = 3;

/** Worker: simulates every n-th pair from i and prints [i, j, share] per pair. */
function runPart(trials: number, part: number, parts: number) {
  let index = 0;
  HANDS.forEach((hand, i) => {
    for (let j = i + 1; j < HANDS.length; j++) {
      if (index++ % parts !== part) continue;
      const against = HANDS[j]!;
      const random = seededRandom(SEED, handKey(hand) + handKey(against));
      console.log(JSON.stringify([i, j, simulateHeadsUp(hand, against, trials, random)]));
    }
  });
}

async function runAll(trials: number) {
  const shares = HANDS.map(() => HANDS.map(() => 0.5));
  for (const [i, j, share] of (await runParts(__filename, [String(trials)])) as [
    number,
    number,
    number,
  ][]) {
    // Rounded once, so the two sides of a pair add up to exactly 1.
    const rounded = Number(share.toFixed(DIGITS));
    shares[i]![j] = rounded;
    shares[j]![i] = Number((1 - rounded).toFixed(DIGITS));
  }
  // One line per hand, in chart order, so a diff shows which hands moved.
  const rows = HANDS.map((hand, i) => `    "${handKey(hand)}": [${shares[i]!.join(', ')}]`);
  const file = join(__dirname, '../src/hands/math/headsup.json');
  writeFileSync(
    file,
    `{\n  "trials": ${trials},\n  "seed": ${SEED},\n` +
      `  "against": [${HANDS.map((hand) => `"${handKey(hand)}"`).join(', ')}],\n` +
      `  "hands": {\n${rows.join(',\n')}\n  }\n}\n`,
  );
  console.log(`Wrote ${file}`);
}

const trials = trialsArg(process.argv, 400_000);
const part = partOf(process.argv);
if (part) runPart(trials, ...part);
else void runAll(trials);
