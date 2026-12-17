/**
 * Deals every hand pair on every flop family and stores each deal's cell, for
 * `scripts/afterFlopModel.ts`. Cells depend on the cards only, not on any policy or bet size,
 * so one set serves training, every table and every spike. They are cached under
 * node_modules/.cache, keyed by the fingerprint of what makes them.
 *
 *   (run by afterFlopModel.ts, once per core, with --part i/n)
 */
import { closeSync, mkdirSync, openSync, readFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';

import {
  flopFamilies,
  dealCells,
  HAND_PAIRS,
  handPair,
  type DealCells,
} from '../src/opponents/math/deals';
import { FlopStrengths } from '../src/opponents/math/strength';
import { DEALS } from '../src/opponents/math/afterFlop';
import { HANDS } from '../src/hands/cards';
import { seededRandom } from '../src/hands/math/simulate';
import { partOf } from './parts';

/** The cache file of part `part` of `parts` in `directory`. */
function dealsFile(directory: string, part: number, parts: number): string {
  return join(directory, `part-${part}-of-${parts}.bin`);
}

/** Reads one part's cells back. */
export function readDeals(file: string): DealCells {
  const bytes = readFileSync(file);
  const words = new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
  const capacity = words[0]!;
  return {
    capacity,
    count: words.subarray(1, 1 + HAND_PAIRS),
    cells: words.subarray(1 + HAND_PAIRS),
  };
}

/** Worker: deals on every n-th flop family from i, writes the cells, and prints the file. */
function runPart(directory: string, part: number, parts: number) {
  const families = flopFamilies().filter((_, i) => i % parts === part);
  const triesOf = (weight: number) => (weight / 4) * DEALS.tries;
  const capacity = families.reduce((sum, { weight }) => sum + triesOf(weight), 0);
  const cells = new Uint32Array(HAND_PAIRS * capacity);
  const count = new Uint32Array(HAND_PAIRS);
  for (const { cards, weight } of families) {
    const flop = new FlopStrengths(cards);
    const random = seededRandom(DEALS.seed, cards.join(','));
    for (let mine = 0; mine < HANDS.length; mine++) {
      for (let theirs = 0; theirs < HANDS.length; theirs++) {
        const pair = handPair(mine, theirs);
        dealCells(flop, mine, theirs, triesOf(weight), random, (cell) => {
          cells[pair * capacity + count[pair]!++] = cell;
        });
      }
    }
  }
  mkdirSync(directory, { recursive: true });
  const file = dealsFile(directory, part, parts);
  const fd = openSync(file, 'w');
  writeSync(fd, Uint32Array.of(capacity));
  writeSync(fd, count);
  writeSync(fd, cells);
  closeSync(fd);
  console.log(JSON.stringify(file));
}

const part = partOf(process.argv);
if (part) runPart(process.argv[2]!, ...part);
