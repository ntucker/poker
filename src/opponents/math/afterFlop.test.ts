import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { handKey, HANDS } from '../../hands/cards';
import { headsUpShare } from '../../hands/math/headsUp';
import { meetings } from '../../hands/holdings';
import {
  AFTER_FLOP_LEVELS,
  DEPTHS,
  fingerprint,
  flopTablesInputs,
  LINES,
  ORDERS_INPUTS,
  POSITIONS,
  valueAt,
  type AfterFlopTable,
  type TableKey,
} from './afterFlop';

const read = <T>(file: string) => JSON.parse(readFileSync(join(__dirname, file), 'utf8')) as T;
const orders = read<{ fingerprint: string; orders: Record<string, { order: string[] }> }>(
  'orders.json',
);
const index = read<{
  fingerprint: string;
  checkDown: { sumOfSquaredScores: number; limit: number };
}>('flop/index.json');
const tables = HANDS.map((hand) => read<AfterFlopTable>(`flop/${handKey(hand)}.json`));

const KEYS: TableKey[] = LINES.flatMap((line) =>
  POSITIONS.flatMap((position) => AFTER_FLOP_LEVELS.map((level) => ({ line, position, level }))),
);

/** A hand's value per flop pot against a random hand: each hand weighted by how often they meet. */
function againstAnyHand(mine: number, key: TableKey, depth: number): number {
  let total = 0;
  let weight = 0;
  HANDS.forEach((against, theirs) => {
    const w = meetings(mine, theirs);
    const allIn = headsUpShare(HANDS[mine]!, against);
    total += w * valueAt(tables[mine]!, against, key, depth, allIn);
    weight += w;
  });
  return total / weight;
}

describe('generated after-flop data', () => {
  it('was made from the inputs in the code', () => {
    // A changed input with tables left stale fails here: rerun scripts/orders.ts and
    // scripts/after-flop.ts.
    expect(orders.fingerprint).toBe(fingerprint(ORDERS_INPUTS));
    const tablesFingerprint = fingerprint(flopTablesInputs(orders.fingerprint));
    expect(index.fingerprint).toBe(tablesFingerprint);
    expect(read<{ fingerprint: string }>('player-policy.json').fingerprint).toBe(tablesFingerprint);
    for (const table of tables) expect(table.fingerprint).toBe(tablesFingerprint);
  });

  it('orders every hand once in each order', () => {
    for (const { order } of Object.values(orders.orders)) {
      expect([...order].sort()).toEqual(HANDS.map(handKey).sort());
    }
  });

  it('matches the all-in win share when everyone checks and calls', () => {
    expect(index.checkDown.sumOfSquaredScores).toBeLessThan(index.checkDown.limit);
  });

  it('values no hand above AA against a random hand', () => {
    for (const key of KEYS) {
      for (const depth of DEPTHS) {
        const aces = againstAnyHand(0, key, depth);
        for (let h = 1; h < HANDS.length; h++) {
          expect(againstAnyHand(h, key, depth)).toBeLessThan(aces);
        }
      }
    }
  });

  it('moves smoothly with depth, from the all-in share at 0', () => {
    // A doubling of the stack moves a hand's value against a random hand by under half a pot.
    for (const key of KEYS) {
      HANDS.forEach((_, h) => {
        const values = [0, ...DEPTHS].map((depth) => againstAnyHand(h, key, depth));
        for (let d = 1; d < values.length; d++) {
          expect(Math.abs(values[d]! - values[d - 1]!)).toBeLessThan(0.5);
        }
      });
    }
  });
});

describe('valueAt', () => {
  const table = tables[0]!;
  const kings = HANDS[14]!;
  const key: TableKey = { line: 'unraised', position: 'inPosition', level: 'default' };

  it('reads the all-in share at depth 0 and straight between stored depths', () => {
    expect(valueAt(table, kings, key, 0, 0.82)).toBe(0.82);
    const [at4, at8] = [4, 8].map((depth) => valueAt(table, kings, key, depth, 0.82));
    expect(valueAt(table, kings, key, 5, 0.82)).toBeCloseTo(at4! + (at8! - at4!) / 4, 12);
    expect(valueAt(table, kings, key, 0.5, 0.82)).toBeCloseTo(
      (0.82 + valueAt(table, kings, key, 1, 0.82)) / 2,
      12,
    );
  });

  it('reads anything deeper than the deepest stored depth as that depth', () => {
    expect(valueAt(table, kings, key, 40, 0.82)).toBe(valueAt(table, kings, key, 32, 0.82));
  });
});
