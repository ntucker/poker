/**
 * Writes src/opponents/math/orders.json: the three hand orders of part 1 of
 * docs/plans/opponent-model.md. A hand's score is its after-flop value per flop pot against a
 * random hand, played with the player's policy against each opponent level, at a 100-blind
 * stack behind a 6-blind pot, averaged over the two positions. The policy trains on the ranges
 * of the calibrated default (`calibration.json`), or of `REFERENCE_PROFILE` before there is
 * one; `scripts/opponents.ts` runs this and the calibration in turns until both settle.
 *
 *   npx tsx scripts/orders.ts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { handKey, handOfKey, HANDS, type Hand } from '../src/hands/cards';
import { winRate } from '../src/hands/math/winRate';
import {
  AFTER_FLOP_LEVELS,
  cutsOf,
  fingerprint,
  ordersInputs,
  REFERENCE_PROFILE,
  type AfterFlopLevel,
  type ReferenceProfile,
} from '../src/opponents/math/afterFlop';
import { crossing, orderBy, type HandOrder } from '../src/opponents/range';
import { loadDeals, orderScores, trainPolicies } from './afterFlopModel';

const MATH = join(__dirname, '../src/opponents/math');
const readIfThere = <T>(file: string): T | undefined =>
  existsSync(join(MATH, file))
    ? (JSON.parse(readFileSync(join(MATH, file), 'utf8')) as T)
    : undefined;

async function main() {
  const deals = await loadDeals();
  const profile =
    readIfThere<{ training: ReferenceProfile }>('calibration.json')?.training ?? REFERENCE_PROFILE;
  const inputs = ordersInputs(profile);
  const cuts = cutsOf(profile);
  // Rounds start from the orders already found, or from the all-in share against a random hand.
  const shipped = readIfThere<{ orders: { default: { order: string[] } } }>('orders.json');
  let order: HandOrder =
    shipped?.orders.default.order.map(handOfKey) ??
    orderBy(HANDS.map((hand: Hand) => winRate(hand, 2)));
  const rounds: number[] = [];
  const found: Record<AfterFlopLevel, Float64Array>[] = [];
  let settled = 'ran out of rounds';
  let before: HandOrder | undefined;
  for (let round = 0; round < inputs.orders.rounds; round++) {
    found.push(orderScores(deals, trainPolicies(deals, order, profile)));
    const next = orderBy(found.at(-1)!.default);
    // An order reaches training only through the ranges the profile's cuts make, so when no hand
    // crosses one, the next round would train the same policies: the rounds have converged.
    rounds.push(crossing(order, next, cuts));
    console.error(`Round ${round + 1}: ${rounds.at(-1)} hands cross a cut of the training profile`);
    if (rounds.at(-1) === 0) {
      settled = 'converged';
      break;
    }
    // Two rounds that swap the same near-tied hands back and forth: their scores differ by
    // dealing noise, so the order takes the two rounds' average.
    if (before && crossing(next, before, cuts) === 0) {
      const [a, b] = found.slice(-2) as [
        Record<AfterFlopLevel, Float64Array>,
        Record<AfterFlopLevel, Float64Array>,
      ];
      found.push(
        Object.fromEntries(
          AFTER_FLOP_LEVELS.map((level) => [level, a[level].map((x, h) => (x + b[level][h]!) / 2)]),
        ) as Record<AfterFlopLevel, Float64Array>,
      );
      settled = 'averaged a two-round cycle';
      break;
    }
    before = order;
    order = next;
  }
  console.error(settled);
  const last = found.at(-1)!;
  const levels = AFTER_FLOP_LEVELS.map((level) => {
    const score = last[level];
    const ordered = orderBy(score);
    const keys = ordered.map(handKey);
    const scored = ordered.map((hand) => score[HANDS.indexOf(hand)]!.toFixed(3));
    return `    "${level}": {\n      "order": ${JSON.stringify(keys)},\n      "score": [${scored.join(', ')}]\n    }`;
  });
  const file = join(MATH, 'orders.json');
  writeFileSync(
    file,
    `{\n  "fingerprint": "${fingerprint(inputs)}",\n` +
      `  "handsCrossingACutEachRound": ${JSON.stringify(rounds)},\n` +
      `  "settled": "${settled}",\n` +
      `  "orders": {\n${levels.join(',\n')}\n  }\n}\n`,
  );
  console.log(`Wrote ${file}`);
}

void main();
