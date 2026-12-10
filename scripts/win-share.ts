/**
 * Writes src/hands/math/win-share.json: for each of the 169 starting hands, the
 * share of the pot it wins all-in against 1 to 8 random hands. The app only
 * reads that file, so tiers and screens can change without running this again.
 *
 *   npx tsx scripts/win-share.ts [trials]
 *
 * The seed is fixed, so the same trial count writes the same file.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { PLAYER_COUNTS } from '../src/players/players';
import { CHART, handName } from '../src/hands/cards';
import { seededRandom, winShare } from '../src/hands/math/simulate';

const trials = Number(process.argv[2] ?? 200_000);
const seed = 20261210;
const random = seededRandom(seed);

const rows = CHART.flat().map((hand) => {
  const shares = PLAYER_COUNTS.map((players) =>
    Number(winShare(hand, players, trials, random).toFixed(4)),
  );
  process.stdout.write('.');
  return `    "${handName(hand)}": [${shares.join(', ')}]`;
});

const file = join(__dirname, '../src/hands/math/win-share.json');
// One line per hand, in chart order, so a diff shows which hands moved.
writeFileSync(
  file,
  `{\n  "trials": ${trials},\n  "seed": ${seed},\n  "players": [${PLAYER_COUNTS.join(', ')}],\n` +
    `  "hands": {\n${rows.join(',\n')}\n  }\n}\n`,
);
console.log(`\nWrote ${file}`);
