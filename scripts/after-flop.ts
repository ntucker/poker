/**
 * Writes the after-flop tables of part 3 of docs/plans/opponent-model.md, for the calibrated
 * default profile (`calibration.json`, from scripts/calibrate.ts):
 *
 * - src/opponents/math/flop/<hand>.bin: for one of the player's 169 hands, its value per flop
 *   pot against each of the 169 hands, by pre-flop line, position, opponent level and depth
 *   (`src/opponents/math/tableFile.ts`), and flop/files.ts, which bundles them for the app;
 * - src/opponents/math/flop/index.json: the fingerprint, the sanity checks of the run, and how
 *   many hands the trained policy would move across a calibrated cut of each hand order;
 * - src/opponents/math/player-policy.json: the player's frozen policy by information key;
 * - the working table piece C prices calls with (not shipped; see `loadWorkingTable`).
 *
 *   npx tsx scripts/opponents.ts (or, once orders and calibration are settled, this alone)
 *
 * The player's policy is trained first, against the calibrated default's ranges on each line
 * (`Calibration.training`) in the default hand order, and frozen before any table is filled.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { handKey, handOfKey, HANDS } from '../src/hands/cards';
import winShare from '../src/hands/math/win-share.json';
import {
  AFTER_FLOP_LEVELS,
  cutsOf,
  DEPTHS,
  fingerprint,
  LINES,
  opponentPolicy,
  ordersInputs,
  POSITIONS,
  TABLE_GAMES,
  tableOffset,
} from '../src/opponents/math/afterFlop';
import { handPair, pairValues, valueAgainst, type PairValues } from '../src/opponents/math/deals';
import type { Game } from '../src/opponents/math/game';
import { ACTIONS, policyIndex, SITUATIONS, type Situation } from '../src/opponents/math/policy';
import type { TrainedFromStarts } from '../src/opponents/math/bestResponse';
import {
  canDraw,
  CLASSES,
  STREETS,
  strengthName,
  strengthOf,
} from '../src/opponents/math/strength';
import { encodeTable, flopTablesInputs } from '../src/opponents/math/tableFile';
import type { Calibration } from '../src/opponents/math/calibration';
import { anyHand, crossedHands, orderBy, pairWeight, type HandOrder } from '../src/opponents/range';
import {
  errorSummary,
  loadMultiway,
  multiwayPolicyName,
  type TrainedLine,
} from './afterFlopMultiway';
import {
  checkDownGame,
  gameAt,
  loadDeals,
  orderScores,
  policyFor,
  policyName,
  trainPolicies,
  writeWorkingTable,
  type TrainedPolicy,
} from './afterFlopModel';
import { readCalibration } from './profileModel';

const OUT = join(__dirname, '../src/opponents/math');

async function main() {
  const started = Date.now();
  const orders = JSON.parse(readFileSync(join(OUT, 'orders.json'), 'utf8')) as {
    fingerprint: string;
    orders: Record<string, { order: string[] }>;
  };
  const calibration = readCalibration();
  if (orders.fingerprint !== fingerprint(ordersInputs(calibration.training))) {
    throw new Error('orders.json is stale: run scripts/opponents.ts first');
  }
  const order = orders.orders.default!.order.map(handOfKey);
  const tablesFingerprint = fingerprint(
    flopTablesInputs(orders.orders.default!.order, calibration.training),
  );

  const deals = await loadDeals();
  const policies = trainPolicies(deals, order, calibration.training);
  const stuck = policies.filter(({ trained }) => !trained.converged).map(policyName);
  if (stuck.length > 0)
    throw new Error(`the player's policy did not converge: ${stuck.join(', ')}`);
  writePolicies(policies, tablesFingerprint);

  // Games in the tables' own layout (`tableOffset`), the check-down game last.
  const games: Game[] = [];
  for (const line of LINES) {
    for (const position of POSITIONS) {
      for (const level of AFTER_FLOP_LEVELS) {
        if (games.length !== tableOffset(line, position, level)) throw new Error('layout');
        for (const depth of DEPTHS) {
          const policy = policyFor(policies, line, depth, position);
          games.push(gameAt(policy, opponentPolicy(level), position, depth));
        }
      }
    }
  }
  const values = pairValues(deals, [...games, checkDownGame()]);
  const checkDown = checkDownAgainstWinShare(values, games.length);

  const multiway = await loadMultiway(orders.orders.default!.order, calibration.training);
  const cycled = multiway.policies.filter((p) => !p.converged).map(multiwayPolicyName);
  writeMultiwayPolicies(multiway.policies, tablesFingerprint);

  mkdirSync(join(OUT, 'flop'), { recursive: true });
  if (games.length !== TABLE_GAMES) throw new Error('layout');
  HANDS.forEach((hand, mine) => {
    const table = new Float64Array(HANDS.length * TABLE_GAMES);
    HANDS.forEach((_, theirs) => {
      table.set(values.row(handPair(mine, theirs)).subarray(0, TABLE_GAMES), theirs * TABLE_GAMES);
    });
    writeFileSync(
      join(OUT, 'flop', `${handKey(hand)}.bin`),
      encodeTable({
        fingerprint: tablesFingerprint,
        hand: handKey(hand),
        values: table,
        multiway: multiway.values.get(handKey(hand))!,
      }),
    );
  });
  writeFileSync(join(OUT, 'flop', 'files.ts'), filesModule());
  const dealt = Array.from(values.counts);
  writeFileSync(
    join(OUT, 'flop', 'index.json'),
    JSON.stringify(
      {
        fingerprint: tablesFingerprint,
        dealsPerPair: { fewest: Math.min(...dealt), most: Math.max(...dealt) },
        checkDown,
        ordersUnderTrainedPolicy: ordersMoved(deals, policies, orders.orders, calibration),
        multiway: {
          missingBands: multiway.missing,
          cycledPolicies: cycled,
          standardErrors: errorSummary(multiway.errors),
        },
      },
      null,
      2,
    ) + '\n',
  );
  await writeWorkingTable(deals);
  console.error(`Done in ${((Date.now() - started) / 1000).toFixed(0)} s`);
}

/**
 * A check that the orders and the calibration settled together (`scripts/opponents.ts`): scored
 * with the shipped policy, how many hands of each order change place, and which cross the
 * calibrated `plays` or `raises` cut or any edge of the training ranges. Settled orders cross
 * none (a test checks).
 */
function ordersMoved(
  deals: Parameters<typeof orderScores>[0],
  policies: readonly TrainedPolicy[],
  shipped: Record<string, { order: string[] }>,
  { plays, raises, training }: Calibration,
) {
  const scores = orderScores(deals, policies);
  return Object.fromEntries(
    AFTER_FLOP_LEVELS.map((level) => {
      const before: HandOrder = shipped[level]!.order.map(handOfKey);
      const after = orderBy(scores[level]);
      return [
        level,
        {
          handsChangingPlace: before.filter((hand, i) => after[i] !== hand).length,
          handsCrossingPlays: crossedHands(before, after, [plays]).map(handKey),
          handsCrossingRaises: crossedHands(before, after, [raises]).map(handKey),
          handsCrossingTrainingCuts: crossedHands(before, after, cutsOf(training)).map(handKey),
        },
      ];
    }),
  );
}

/**
 * The module that names every hand's file to the bundler, so each ships as an asset that the app
 * loads only when it needs that hand.
 */
function filesModule() {
  const lines = HANDS.map(handKey).map((key) => `  '${key}': require('./${key}.bin'),`);
  return (
    `// Written by scripts/after-flop.ts: each hand's table file, as a bundled asset.\n` +
    `/* eslint-disable @typescript-eslint/no-require-imports */\n` +
    `export const FLOP_FILES: Readonly<Record<string, number>> = {\n${lines.join('\n')}\n};\n`
  );
}

/**
 * The check-down game's value against a random hand is the all-in share, so it must match
 * win-share.json within the sampling error of both: one statistic over all 169 hands, the sum
 * of squared standard scores, which is about 169 when they agree.
 */
function checkDownAgainstWinShare(values: PairValues, g: number) {
  const shares = valueAgainst(values, g, anyHand());
  const published = winShare.hands as Record<string, number[]>;
  let sum = 0;
  HANDS.forEach((hand, mine) => {
    const share = shares[mine]!;
    const p = published[handKey(hand)]![0]!;
    // The weighted mean's variance: each pair's p(1 − p) over its deals, by its weight squared.
    let weight = 0;
    let variance = 0;
    HANDS.forEach((_, theirs) => {
      const w = pairWeight(anyHand(), mine, theirs);
      weight += w;
      variance += (w * w * p * (1 - p)) / values.counts[handPair(mine, theirs)]!;
    });
    variance = variance / (weight * weight) + (p * (1 - p)) / winShare.trials;
    sum += (share - p) ** 2 / variance;
  });
  return {
    sumOfSquaredScores: Number(sum.toFixed(1)),
    hands: HANDS.length,
    // About 4 standard deviations of a sum of 169 squared scores above its mean of 169.
    limit: Math.round(HANDS.length + 4 * Math.sqrt(2 * HANDS.length)),
  };
}

/** Writes each trained heads-up policy's actions by street, strength and situation. */
function writePolicies(policies: readonly TrainedPolicy[], tablesFingerprint: string) {
  const out = Object.fromEntries(
    policies.map((entry) => {
      // Out of position the player never faces a check; in position it never acts first.
      const situations = SITUATIONS.filter((s) =>
        entry.position === 'inPosition' ? s !== 'first' : s !== 'facingCheck',
      );
      return [policyName(entry), describePolicy(entry.trained, situations)];
    }),
  );
  writeFileSync(
    join(OUT, 'player-policy.json'),
    JSON.stringify({ fingerprint: tablesFingerprint, policies: out }, null, 1) + '\n',
  );
}

/** Writes each trained multiway policy the same way, by count, line, place and depth. */
function writeMultiwayPolicies(policies: readonly TrainedLine[], tablesFingerprint: string) {
  const out = Object.fromEntries(
    policies.map((entry) => [
      multiwayPolicyName(entry),
      describePolicy({ ...entry, policy: Float64Array.from(entry.policy) }, SITUATIONS),
    ]),
  );
  writeFileSync(
    join(OUT, 'multiway-policy.json'),
    JSON.stringify({ fingerprint: tablesFingerprint, policies: out }) + '\n',
  );
}

/** A trained policy's action at each street, strength and one of `situations`. */
function describePolicy(trained: TrainedFromStarts, situations: readonly Situation[]) {
  return {
    sweeps: trained.sweeps,
    converged: trained.converged,
    start: trained.start,
    valueByStart: Object.fromEntries(
      Object.entries(trained.values).map(([start, value]) => [start, Number(value.toFixed(4))]),
    ),
    ...Object.fromEntries(
      STREETS.map((street, s) => [
        street,
        Object.fromEntries(
          Array.from({ length: CLASSES }, (_, cls) => cls).flatMap((cls) =>
            (canDraw(cls, s) ? [false, true] : [false]).map((draws) => [
              strengthName(cls, draws),
              Object.fromEntries(
                situations.map((situation) => {
                  const at = policyIndex(s, strengthOf(cls, draws), SITUATIONS.indexOf(situation));
                  const options = ACTIONS[situation];
                  const best = options.findIndex((_, a) => trained.policy[at + a] === 1);
                  // A key no deal reaches keeps the starting policy's chances.
                  const chances = options.map((_, a) => trained.policy[at + a]);
                  return [situation, best >= 0 ? options[best] : chances];
                }),
              ),
            ]),
          ),
        ),
      ]),
    ),
  };
}

void main();
