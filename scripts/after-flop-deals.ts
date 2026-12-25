/**
 * Deals every hand pair on every flop family and stores each deal's cell, for
 * `scripts/afterFlopModel.ts`. Cells depend on the cards only, not on any policy or bet size,
 * so one set serves training, every table and every spike. They are cached under
 * node_modules/.cache, keyed by the fingerprint of what makes them.
 *
 *   (run by afterFlopModel.ts, once per core, with --part i/n; each part deals every n-th
 *   shard of `DEALS.shards`)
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

/** The cache file of shard `shard` in `directory`. */
function dealsFile(directory: string, shard: number): string {
  return join(directory, `shard-${shard}-of-${DEALS.shards}.bin`);
}

/** Every shard's cache file in `directory`, in shard order, so sums over them never depend on
 * how many cores dealt them. */
export function dealsFiles(directory: string): string[] {
  return Array.from({ length: DEALS.shards }, (_, shard) => dealsFile(directory, shard));
}

/** Reads one shard's cells back, checking that the file holds all of them. */
export function readDeals(file: string): DealCells {
  const bytes = readFileSync(file);
  const words = new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
  const capacity = words[0]!;
  const expected = 4 * (1 + HAND_PAIRS + HAND_PAIRS * capacity);
  if (bytes.byteLength !== expected) {
    throw new Error(`${file} holds ${bytes.byteLength} bytes, not ${expected}: delete the cache`);
  }
  return {
    capacity,
    count: words.subarray(1, 1 + HAND_PAIRS),
    cells: words.subarray(1 + HAND_PAIRS),
  };
}

/** Writes all of `data` to `fd`, however many writes it takes. */
function writeAll(fd: number, data: Uint32Array) {
  const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  for (let at = 0; at < bytes.length;) at += writeSync(fd, bytes, at);
}

/** Deals on every flop family of `shard` and writes the cells to its file. */
function dealShard(directory: string, shard: number): string {
  const families = flopFamilies().filter((_, i) => i % DEALS.shards === shard);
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
  const file = dealsFile(directory, shard);
  const fd = openSync(file, 'w');
  writeAll(fd, Uint32Array.of(capacity));
  writeAll(fd, count);
  writeAll(fd, cells);
  closeSync(fd);
  return file;
}

/** Worker: deals every n-th shard from i and prints each file it wrote. */
function runPart(directory: string, part: number, parts: number) {
  for (let shard = part; shard < DEALS.shards; shard += parts) {
    console.log(JSON.stringify(dealShard(directory, shard)));
  }
}

const part = partOf(process.argv, __filename);
if (part) runPart(process.argv[2]!, ...part);
