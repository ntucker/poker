/**
 * Writes the after-flop tables of part 3 of docs/plans/opponent-model.md:
 *
 * - src/opponents/math/flop/<hand>.json: for one of the player's 169 hands, its value per flop
 *   pot against each of the 169 hands, by pre-flop line, position, opponent level and depth;
 * - src/opponents/math/flop/index.json: the fingerprint and the sanity checks of the run;
 * - src/opponents/math/player-policy.json: the player's frozen policy by information key;
 * - the working table piece C prices calls with (not shipped; see `loadWorkingTable`).
 *
 *   npx tsx scripts/orders.ts && npx tsx scripts/after-flop.ts
 *
 * The player's policy is trained first, against the reference ranges of each line in the
 * default hand order, and frozen before any table is filled.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { handKey, handOfKey, HANDS } from '../src/hands/cards';
import winShare from '../src/hands/math/win-share.json';
import {
  AFTER_FLOP_LEVELS,
  DEPTHS,
  fingerprint,
  flopTablesInputs,
  LINES,
  opponentPolicy,
  ORDERS_INPUTS,
  POSITIONS,
  tableOffset,
} from '../src/opponents/math/afterFlop';
import type { Trained } from '../src/opponents/math/bestResponse';
import type { Game } from '../src/opponents/math/game';
import { ACTIONS, policyIndex, SITUATIONS, STREETS } from '../src/opponents/math/policy';
import { canDraw, CLASSES, strengthOf } from '../src/opponents/math/strength';
import {
  checkDownGame,
  gameAt,
  handWeights,
  loadDeals,
  pairWeight,
  pairValues,
  policyKey,
  trainPolicies,
  valueAgainst,
  writeWorkingTable,
} from './afterFlopModel';

const OUT = join(__dirname, '../src/opponents/math');

async function main() {
  const started = Date.now();
  const orders = JSON.parse(readFileSync(join(OUT, 'orders.json'), 'utf8')) as {
    fingerprint: string;
    orders: Record<string, { order: string[] }>;
  };
  if (orders.fingerprint !== fingerprint(ORDERS_INPUTS)) {
    throw new Error('orders.json is stale: run scripts/orders.ts first');
  }
  const order = orders.orders.default!.order.map(handOfKey);
  const tablesFingerprint = fingerprint(flopTablesInputs(orders.fingerprint));

  const deals = await loadDeals();
  const policies = trainPolicies(deals, order);
  const stuck = [...policies].filter(([, trained]) => !trained.converged).map(([key]) => key);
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
          const trained = policies.get(policyKey(line, depth, position))!;
          games.push(gameAt(trained.policy, opponentPolicy(level), position, depth));
        }
      }
    }
  }
  const width = games.length + 1;
  const { values, counts } = pairValues(deals, [...games, checkDownGame()]);
  const checkDown = checkDownAgainstWinShare(values, counts, width);

  mkdirSync(join(OUT, 'flop'), { recursive: true });
  HANDS.forEach((hand, mine) => {
    const rows = HANDS.map((against, theirs) => {
      const at = (mine * HANDS.length + theirs) * width;
      const row = Array.from(values.subarray(at, at + games.length), (v) => v.toFixed(3));
      return `    "${handKey(against)}": [${row.join(',')}]`;
    });
    writeFileSync(
      join(OUT, 'flop', `${handKey(hand)}.json`),
      `{\n  "fingerprint": "${tablesFingerprint}",\n  "hand": "${handKey(hand)}",\n` +
        `  "against": {\n${rows.join(',\n')}\n  }\n}\n`,
    );
  });
  const dealt = Array.from(counts);
  writeFileSync(
    join(OUT, 'flop', 'index.json'),
    JSON.stringify(
      {
        fingerprint: tablesFingerprint,
        dealsPerPair: { fewest: Math.min(...dealt), most: Math.max(...dealt) },
        checkDown,
      },
      null,
      2,
    ) + '\n',
  );
  await writeWorkingTable(deals);
  console.error(`Done in ${((Date.now() - started) / 1000).toFixed(0)} s`);
}

/**
 * The check-down game's value against a random hand is the all-in share, so it must match
 * win-share.json within the sampling error of both: one statistic over all 169 hands, the sum
 * of squared standard scores, which is about 169 when they agree.
 */
function checkDownAgainstWinShare(values: Float64Array, counts: Float64Array, width: number) {
  const anyHand = handWeights(HANDS, { from: 0, to: 1 });
  const shares = valueAgainst(values, width, width - 1, anyHand);
  const published = winShare.hands as Record<string, number[]>;
  let sum = 0;
  HANDS.forEach((hand, mine) => {
    const share = shares[mine]!;
    const p = published[handKey(hand)]![0]!;
    // The weighted mean's variance: each pair's p(1 − p) over its deals, by its weight squared.
    let weight = 0;
    let variance = 0;
    HANDS.forEach((_, theirs) => {
      const w = pairWeight(anyHand, mine, theirs);
      weight += w;
      variance += (w * w * p * (1 - p)) / counts[mine * HANDS.length + theirs]!;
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

/** Writes each trained policy's actions by street, strength and situation. */
function writePolicies(policies: ReadonlyMap<string, Trained>, tablesFingerprint: string) {
  const out: Record<string, unknown> = {};
  for (const [key, trained] of policies) {
    const position = key.split('/')[2];
    const situations = SITUATIONS.filter((s) =>
      position === 'inPosition' ? s !== 'first' : s !== 'facingCheck',
    );
    out[key] = {
      sweeps: trained.sweeps,
      converged: trained.converged,
      ...Object.fromEntries(
        STREETS.map((street, s) => [
          street,
          Object.fromEntries(
            Array.from({ length: CLASSES }, (_, cls) => cls).flatMap((cls) =>
              (canDraw(cls, s) ? [false, true] : [false]).map((draws) => [
                `c${cls}${draws ? 'draw' : ''}`,
                Object.fromEntries(
                  situations.map((situation) => {
                    const at = policyIndex(
                      s,
                      strengthOf(cls, draws),
                      SITUATIONS.indexOf(situation),
                    );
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
  writeFileSync(
    join(OUT, 'player-policy.json'),
    JSON.stringify({ fingerprint: tablesFingerprint, policies: out }, null, 1) + '\n',
  );
}

void main();
