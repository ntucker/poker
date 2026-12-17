/**
 * Writes src/hands/math/win-share.json: for each of the 169 starting hands, the
 * share of the pot it takes all-in against 1 to 8 random hands. The app only
 * reads that file, so tiers and screens can change without running this again.
 *
 *   npx tsx scripts/win-share.ts [trials]
 *
 * Each hand draws from its own seeded stream, so the same trial count writes
 * the same file however the work is split across processes.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { CHART, handKey } from '../src/hands/cards';
import { seededRandom, winShares } from '../src/hands/math/simulate';
import { PLAYER_COUNTS } from '../src/players/players';
import { partOf, runParts, trialsArg } from './parts';

const SEED = 20261210;
const HANDS = CHART.flat();
const MAX_PLAYERS = PLAYER_COUNTS.at(-1)!;
// winShares returns tables of 2 up to MAX_PLAYERS, one entry each.
if (PLAYER_COUNTS.some((n, i) => n !== i + 2))
  throw new Error('PLAYER_COUNTS must run 2, 3, 4 and on');

/** Worker: `--part i/n` simulates every n-th hand from i and prints one JSON line per hand. */
function runPart(trials: number, part: number, parts: number) {
  HANDS.forEach((hand, index) => {
    if (index % parts !== part) return;
    const name = handKey(hand);
    // One stream and one set of deals per hand serves every table size.
    const shares = winShares(hand, MAX_PLAYERS, trials, seededRandom(SEED, name)).map((share) =>
      Number(share.toFixed(4)),
    );
    console.log(JSON.stringify([name, shares]));
  });
}

async function runAll(trials: number) {
  const byName = new Map((await runParts(__filename, [String(trials)])) as [string, number[]][]);
  // One line per hand, in chart order, so a diff shows which hands moved.
  const rows = HANDS.map((hand) => {
    const name = handKey(hand);
    return `    "${name}": [${byName.get(name)!.join(', ')}]`;
  });
  const file = join(__dirname, '../src/hands/math/win-share.json');
  writeFileSync(
    file,
    `{\n  "trials": ${trials},\n  "seed": ${SEED},\n  "players": [${PLAYER_COUNTS.join(', ')}],\n` +
      `  "hands": {\n${rows.join(',\n')}\n  }\n}\n`,
  );
  console.log(`Wrote ${file}`);
}

const trials = trialsArg(process.argv, 10_000_000);
const part = partOf(process.argv);
if (part) runPart(trials, ...part);
else void runAll(trials);
