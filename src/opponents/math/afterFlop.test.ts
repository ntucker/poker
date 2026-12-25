import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { handKey, HANDS } from '../../hands/cards';
import { headsUpShare } from '../../hands/math/headsUp';
import {
  AFTER_FLOP_LEVELS,
  depthBracket,
  DEPTHS,
  fingerprint,
  LINES,
  multiwaySeatings,
  PLACES,
  ordersInputs,
  POSITIONS,
  REFERENCE_PROFILE,
  referenceRanges,
  type ReferenceProfile,
  valueAgainstRange,
  valueAt,
  type AfterFlopTable,
  type TableKey,
} from './afterFlop';
import { FLOP_FILES } from './flop/files';
import { GATE_SETTINGS } from './multiwayGate';
import { multiwayValueAt } from './multiwayTable';
import { decodeTable, flopTablesInputs } from './tableFile';
import { anyHand, type Band } from '../range';

const read = <T>(file: string) => JSON.parse(readFileSync(join(__dirname, file), 'utf8')) as T;
const orders = read<{ fingerprint: string; orders: Record<string, { order: string[] }> }>(
  'orders.json',
);
const index = read<{
  fingerprint: string;
  checkDown: { sumOfSquaredScores: number; limit: number };
}>('flop/index.json');
const { training } = read<{ training: ReferenceProfile }>('calibration.json');
const tables: AfterFlopTable[] = HANDS.map((hand) =>
  decodeTable(readFileSync(join(__dirname, 'flop', `${handKey(hand)}.bin`))),
);

const KEYS: TableKey[] = LINES.flatMap((line) =>
  POSITIONS.flatMap((position) => AFTER_FLOP_LEVELS.map((level) => ({ line, position, level }))),
);

/** A hand's value per flop pot against a random hand. */
const againstAnyHand = (mine: number, key: TableKey, depth: number) =>
  valueAgainstRange(tables[mine]!, anyHand(), key, depth);

/**
 * Depth steps that move more than half a pot, each bounded (queue item 50). After calling a
 * re-raise out of position, against a re-raiser holding about AA and KK, the player's policy
 * answers a turn bet with its second strength class, where AA and KK usually sit, by raising at
 * 1 pot behind and folding at 2. The policy takes one action per class, so AA folds with it.
 */
const KNOWN_JUMPS = [
  { hand: 'AA', line: 'calledReraise', position: 'outOfPosition', depth: 2, bound: 0.65 },
] as const;

describe('generated after-flop data', () => {
  it('was made from the inputs in the code', () => {
    // A changed input with tables left stale fails here: rerun scripts/opponents.ts.
    expect(orders.fingerprint).toBe(fingerprint(ordersInputs(training)));
    const order = orders.orders.default!.order;
    const tablesFingerprint = fingerprint(flopTablesInputs(order, training));
    expect(index.fingerprint).toBe(tablesFingerprint);
    expect(read<{ fingerprint: string }>('player-policy.json').fingerprint).toBe(tablesFingerprint);
    expect(read<{ fingerprint: string }>('multiway-policy.json').fingerprint).toBe(
      tablesFingerprint,
    );
    // The multiway gate's verdicts are of the policies shipped (scripts/opponents.ts runs it).
    expect(read<{ inputs: { policies: string } }>('flop/multiway-gate.json').inputs.policies).toBe(
      tablesFingerprint,
    );
    tables.forEach((table, h) => {
      expect(table.fingerprint).toBe(tablesFingerprint);
      expect(table.hand).toBe(handKey(HANDS[h]!));
    });
  });

  it('judged the multiway gate on the values the app reads', () => {
    interface Spot {
      kind: string;
      hand: string;
      opponents: number;
      line: (typeof LINES)[number];
      place: (typeof PLACES)[number];
      depth: number;
      band: Band;
      levels: Record<(typeof AFTER_FLOP_LEVELS)[number], number>;
      direct: { mean: number; error: number };
      stored: number;
    }
    const gate = read<{
      inputs: { policies: string; prices: number[]; roughShare: number };
      summary: Record<string, { changedBeyondNoise: number; rough: boolean }>;
      spots: Spot[];
    }>('flop/multiway-gate.json');
    // Settings changed without rerunning the gate fail here.
    const { policies: _, ...settings } = gate.inputs;
    expect(settings).toEqual(GATE_SETTINGS);
    expect(gate.spots).toHaveLength(160);
    const beyondNoise: Record<string, number> = {};
    for (const spot of gate.spots) {
      const { multiway } = tables[HANDS.findIndex((h) => handKey(h) === spot.hand)]!;
      // The app's reading: each level's stored value, weighted by the seats that play it.
      const stored = AFTER_FLOP_LEVELS.filter((level) => spot.levels[level] > 0).reduce(
        (sum, level) =>
          sum +
          (spot.levels[level] / spot.opponents) *
            multiwayValueAt(multiway, { ...spot, level }, spot.depth),
        0,
      );
      expect(stored).toBeCloseTo(spot.stored, 9);
      const { mean, error } = spot.direct;
      beyondNoise[spot.kind] =
        (beyondNoise[spot.kind] ?? 0) +
        gate.inputs.prices.filter(
          (price) => stored >= price !== mean >= price && Math.abs(mean - price) > 2 * error,
        ).length;
    }
    for (const [kind, { changedBeyondNoise, rough }] of Object.entries(gate.summary)) {
      expect(beyondNoise[kind]).toBe(changedBeyondNoise);
      const answers =
        gate.spots.filter((spot) => spot.kind === kind).length * gate.inputs.prices.length;
      expect(rough).toBe(changedBeyondNoise / answers > gate.inputs.roughShare);
    }
  });

  it('bundles a file for every hand', () => {
    expect(Object.keys(FLOP_FILES).sort()).toEqual(HANDS.map(handKey).sort());
  });

  it('goes stale when the order it was trained on changes', () => {
    // Any change to the order can move a hand across a range cut, so the tables must go stale.
    const order = [...orders.orders.default!.order];
    [order[10], order[30]] = [order[30]!, order[10]!];
    expect(fingerprint(flopTablesInputs(order, training))).not.toBe(index.fingerprint);
  });

  it('orders every hand once in each order', () => {
    for (const { order } of Object.values(orders.orders)) {
      expect([...order].sort()).toEqual(HANDS.map(handKey).sort());
    }
  });

  it('was trained on orders the shipped policy settles: no hand crosses a training cut', () => {
    const moved = read<{
      ordersUnderTrainedPolicy: Record<string, { handsCrossingTrainingCuts: string[] }>;
    }>('flop/index.json').ordersUnderTrainedPolicy;
    for (const level of AFTER_FLOP_LEVELS) {
      expect(moved[level]!.handsCrossingTrainingCuts).toEqual([]);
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
    // A doubling of the stack moves a hand's value against a random hand by under half a pot,
    // but for the steps in KNOWN_JUMPS, which stay under their own bound.
    for (const key of KEYS) {
      HANDS.forEach((hand, h) => {
        const values = [0, ...DEPTHS].map((depth) => againstAnyHand(h, key, depth));
        for (let d = 1; d < values.length; d++) {
          const known = KNOWN_JUMPS.find(
            (jump) =>
              jump.hand === handKey(hand) &&
              jump.line === key.line &&
              jump.position === key.position &&
              jump.depth === DEPTHS[d - 1],
          );
          expect(Math.abs(values[d]! - values[d - 1]!)).toBeLessThan(known ? known.bound : 0.5);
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
    const allIn = headsUpShare(HANDS[0]!, kings);
    expect(valueAt(table, kings, key, 0)).toBe(allIn);
    const [at4, at8] = [4, 8].map((depth) => valueAt(table, kings, key, depth));
    expect(valueAt(table, kings, key, 5)).toBeCloseTo(at4! + (at8! - at4!) / 4, 12);
    expect(valueAt(table, kings, key, 0.5)).toBeCloseTo(
      (allIn + valueAt(table, kings, key, 1)) / 2,
      12,
    );
  });

  it('reads anything deeper than the deepest stored depth as that depth', () => {
    expect(valueAt(table, kings, key, 40)).toBe(valueAt(table, kings, key, 32));
  });
});

describe('depthBracket', () => {
  it('finds the stored depths around a depth, from all-in at 0', () => {
    const grid = [0, ...DEPTHS];
    expect(depthBracket(100 / 6, grid)).toEqual({
      lower: 16,
      upper: 32,
      share: (100 / 6 - 16) / 16,
    });
    expect(depthBracket(0.25, grid)).toEqual({ lower: 0, upper: 1, share: 0.25 });
    expect(depthBracket(4, grid)).toEqual({ lower: 4, upper: 8, share: 0 });
    expect(depthBracket(64, grid)).toEqual({ lower: 32, upper: 32, share: 0 });
    expect(() => depthBracket(0.5, DEPTHS)).toThrow(RangeError);
  });
});

describe('referenceRanges', () => {
  it('gives the big blind every hand it did not raise when nobody raised', () => {
    const { raises, plays } = REFERENCE_PROFILE;
    expect(referenceRanges('unraised', REFERENCE_PROFILE, 'outOfPosition')).toEqual({
      player: { from: raises, to: 1 },
      opponent: { from: raises, to: plays },
    });
    expect(referenceRanges('unraised', REFERENCE_PROFILE, 'inPosition')).toEqual({
      player: { from: raises, to: plays },
      opponent: { from: raises, to: 1 },
    });
  });

  it('keeps AA in the opener that calls a re-raise, on both sides of the re-raise', () => {
    // With no 4-bets an opener calls a re-raise with its top hands; another seat re-raised.
    const { reraises, callsReraise } = training;
    const callsIt = { from: 0, to: callsReraise };
    expect(referenceRanges('reraised', training, 'inPosition')).toEqual({
      player: { from: 0, to: reraises },
      opponent: callsIt,
    });
    expect(referenceRanges('calledReraise', training, 'inPosition').player).toEqual(callsIt);
    expect(callsReraise / training.raises).toBeGreaterThan(0.9); // nearly every opener calls
  });
});

describe('multiwaySeatings', () => {
  const { raises, plays } = REFERENCE_PROFILE;
  const bigBlind = { from: raises, to: 1 };
  const limps = { from: raises, to: plays };
  const only = (player: Band, opponents: Band[]) => [{ share: 1, player, opponents }];

  it('seats the big blind first and the rest as limpers when nobody raised', () => {
    expect(multiwaySeatings('unraised', REFERENCE_PROFILE, 'first', 3)).toEqual(
      only(bigBlind, [limps, limps, limps]),
    );
    expect(multiwaySeatings('unraised', REFERENCE_PROFILE, 'last', 3)).toEqual(
      only(limps, [bigBlind, limps, limps]),
    );
  });

  it('makes the last opponent the raiser when the player called a raise', () => {
    const headsUp = referenceRanges('calledRaise', REFERENCE_PROFILE, 'outOfPosition');
    expect(multiwaySeatings('calledRaise', REFERENCE_PROFILE, 'middle', 3)).toEqual(
      only(headsUp.player, [headsUp.player, headsUp.player, headsUp.opponent]),
    );
  });

  it("gives every opponent the callers' range when the player raised", () => {
    const headsUp = referenceRanges('raisedAndCalled', REFERENCE_PROFILE, 'outOfPosition');
    expect(multiwaySeatings('raisedAndCalled', REFERENCE_PROFILE, 'first', 2)).toEqual(
      only(headsUp.player, [headsUp.opponent, headsUp.opponent]),
    );
  });

  describe('after a re-raise, one opener and callers that did not open', () => {
    const opener = { from: 0, to: training.callsReraise };
    const reraiser = { from: 0, to: training.reraises };
    const others = { from: training.othersCallFrom, to: training.othersCallTo };

    it('makes each opponent the opener as often when the player re-raised', () => {
      expect(multiwaySeatings('reraised', training, 'first', 3)).toEqual([
        { share: 1 / 3, player: reraiser, opponents: [opener, others, others] },
        { share: 1 / 3, player: reraiser, opponents: [others, opener, others] },
        { share: 1 / 3, player: reraiser, opponents: [others, others, opener] },
      ]);
    });

    it('makes each caller the opener as often when the player called the re-raise', () => {
      expect(multiwaySeatings('calledReraise', training, 'middle', 3)).toEqual([
        { share: 1 / 3, player: opener, opponents: [others, others, reraiser] },
        { share: 1 / 3, player: others, opponents: [opener, others, reraiser] },
        { share: 1 / 3, player: others, opponents: [others, opener, reraiser] },
      ]);
    });

    it('seats exactly one opener, in every seat that could have opened as often', () => {
      for (const line of ['reraised', 'calledReraise'] as const) {
        for (const count of [2, 3, 4, 6, 8]) {
          for (const place of PLACES) {
            const seatings = multiwaySeatings(line, training, place, count);
            // Seats in order: the player, then the opponents.
            const openerShare = Array<number>(count + 1).fill(0);
            for (const { share, player, opponents } of seatings) {
              const isOpener = [player, ...opponents].map(
                (band) => band.from === opener.from && band.to === opener.to,
              );
              expect(isOpener.filter(Boolean)).toHaveLength(1);
              openerShare[isOpener.indexOf(true)]! += share;
            }
            // The re-raiser can't have opened: the player when it re-raised, else the last seat.
            const eligible = line === 'reraised' ? openerShare.slice(1) : openerShare.slice(0, -1);
            for (const share of eligible) expect(share).toBeCloseTo(1 / count, 12);
          }
        }
      }
    });

    it('measures callers that did not open as holding hands an opener would not', () => {
      // Seats that called the open first would have re-raised AA, and most other callers'
      // hands fall below the opener's calling range.
      expect(others.from).toBeGreaterThan(training.reraises);
      expect(others.to).toBeGreaterThan(opener.to);
    });
  });
});
