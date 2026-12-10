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
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { CHART, handName } from '../src/hands/cards';
import { seededRandom, winShares } from '../src/hands/math/simulate';
import { PLAYER_COUNTS } from '../src/players/players';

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
    const name = handName(hand);
    // One stream and one set of deals per hand serves every table size.
    const shares = winShares(hand, MAX_PLAYERS, trials, seededRandom(SEED, name)).map((share) =>
      Number(share.toFixed(4)),
    );
    console.log(JSON.stringify([name, shares]));
  });
}

async function runAll(trials: number) {
  const parts = availableParallelism();
  const outputs = await Promise.all(
    Array.from({ length: parts }, (_, part) => {
      const child = spawn(
        process.execPath,
        [...process.execArgv, __filename, String(trials), `--part`, `${part}/${parts}`],
        { stdio: ['ignore', 'pipe', 'inherit'] },
      );
      let out = '';
      child.stdout.on('data', (chunk: Buffer) => (out += chunk));
      // 'close' waits for the part's output to drain; 'exit' can come first.
      return new Promise<string>((resolve, reject) =>
        child.on('close', (code) =>
          code === 0 ? resolve(out) : reject(new Error(`part ${part} failed`)),
        ),
      );
    }),
  );
  const byName = new Map<string, number[]>(
    outputs.flatMap((out) =>
      out
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line)),
    ),
  );
  // One line per hand, in chart order, so a diff shows which hands moved.
  const rows = HANDS.map((hand) => {
    const name = handName(hand);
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

const trials = Number(process.argv[2] ?? 10_000_000);
if (!Number.isInteger(trials) || trials < 1) {
  console.error(`trials must be a whole number above 0, not ${process.argv[2]}`);
  process.exit(1);
}
const partArg = process.argv.indexOf('--part');
if (partArg > 0) {
  const [part, parts] = process.argv[partArg + 1]!.split('/').map(Number) as [number, number];
  runPart(trials, part, parts);
} else {
  void runAll(trials);
}
