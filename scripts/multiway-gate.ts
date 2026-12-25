/**
 * The multiway band error gate (part 3 of docs/plans/opponent-model.md, "Bounded error"): on
 * reference spots whose opponents do not all hold one band, how often reading the spot as its
 * projected band changes the answer, against a direct simulation with the real ranges.
 *
 *   npx tsx scripts/multiway-gate.ts      (after scripts/after-flop.ts has trained the policies)
 *
 * Four kinds of spot, each with a line, a place and a depth drawn at random:
 *
 * - soft: every opponent's band believed with trust ½ (part 1): half its weight in the band,
 *   half spread over every hand;
 * - differing: each opponent holds its own band of the grid;
 * - mixed: one band, but each opponent on its own `afterFlop` level, against the average of the
 *   levels' values that the app reads;
 * - between: one band and level, but 5 or 7 opponents, read straight between the stored counts
 *   around it, against a direct simulation that plays the policy of the stored count below.
 *
 * The first three use a stored count of opponents.
 *
 * The answer compared is a call: worth taking when the value per flop pot passes the price (the
 * call over the pot after it). Each spot is priced at 0.05, 0.10, …, 0.50.
 *
 * The answer judged is the shipped one: the stored values the app reads (`multiwayValueAt` on
 * the decoded tables), sampling error and all. A changed answer counts against the kind when
 * the direct simulation's mean is more than twice its standard error from the price. To tell
 * projection error from the tables' sampling error, the report also simulates the projected
 * spot at the direct simulation's size (`projection`), which does not decide roughness.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { HANDS, handKey, handOfKey } from '../src/hands/cards';
import { HOLDINGS_OF_HAND } from '../src/hands/holdings';
import { seededRandom } from '../src/hands/math/simulate';
import {
  AFTER_FLOP_LEVELS,
  DEPTHS,
  LINES,
  opponentsBefore,
  PLACES,
  type AfterFlopLevel,
} from '../src/opponents/math/afterFlop';
import { flopFamilies } from '../src/opponents/math/deals';
import { playDeal } from '../src/opponents/math/multiway';
import { dealCards, holdingDraw, seatDeal } from '../src/opponents/math/multiwayDeals';
import {
  BANDS,
  countBracket,
  MULTIWAY_DEALS,
  multiwayValueAt,
  OPPONENT_COUNTS,
  projectedBand,
} from '../src/opponents/math/multiwayTable';
import { decodeTable } from '../src/opponents/math/tableFile';
import { FlopStrengths } from '../src/opponents/math/strength';
import { band, type PerHolding } from '../src/opponents/range';
import {
  flopsByWeight,
  gameOf,
  loadMultiwayPolicies,
  multiwayPolicyName,
} from './afterFlopMultiway';
import { readCalibration } from './profileModel';

const OUT = join(__dirname, '../src/opponents/math');
const SPOTS_PER_KIND = 40;
const DEALS = 20_000;
const FLOPS = 200;
const PRICES = Array.from({ length: 10 }, (_, i) => (i + 1) * 0.05);
const KINDS = ['soft', 'differing', 'mixed', 'between'] as const;
/** The share of a kind's answers that may change beyond noise before the kind is rough (plan: 1 in 20). */
const ROUGH_SHARE = 1 / 20;
type Kind = (typeof KINDS)[number];

/** Where a reference spot is played. */
interface ReferenceSpot {
  readonly line: (typeof LINES)[number];
  readonly place: (typeof PLACES)[number];
  readonly depth: number;
}

/** What one kind of spot counted, for the shipped answers and for the simulated projection. */
interface Tally {
  spots: number;
  answers: number;
  changed: number;
  beyondNoise: number;
  largestGap: number;
  projectionChanged: number;
  projectionBeyondNoise: number;
  projectionLargestGap: number;
}

/** One reference spot as `flop/multiway-gate.json` records it, unrounded. */
interface GateSpot extends ReferenceSpot {
  readonly kind: Kind;
  readonly hand: string;
  readonly opponents: number;
  /** The projected band the app reads. */
  readonly band: { readonly from: number; readonly to: number };
  /** How many seats play each `afterFlop` level. */
  readonly levels: Record<AfterFlopLevel, number>;
  readonly direct: { readonly mean: number; readonly error: number };
  /** The shipped answer: the stored values, averaged over the seats' levels. */
  readonly stored: number;
  readonly projection: { readonly mean: number; readonly error: number };
}

/** The multiway values the app reads for `hand`, from its shipped table file. */
const storedValues = (hand: number) =>
  decodeTable(readFileSync(join(OUT, 'flop', `${handKey(HANDS[hand]!)}.bin`))).multiway;

/** One seat's range and level in a reference spot. */
interface Seat {
  readonly weights: PerHolding;
  readonly level: AfterFlopLevel;
}

async function main() {
  const orders = JSON.parse(readFileSync(join(OUT, 'orders.json'), 'utf8')) as {
    orders: Record<string, { order: string[] }>;
  };
  const keys = orders.orders.default!.order;
  const order = keys.map(handOfKey);
  const { policies } = await loadMultiwayPolicies(keys, readCalibration().training);
  const policyOf = new Map(
    policies.map((p) => [multiwayPolicyName(p), Float64Array.from(p.policy)]),
  );
  const flops = flopsByWeight(flopFamilies(), FLOPS, 0.25).map(
    ({ cards }) => new FlopStrengths(cards),
  );
  const random = seededRandom(MULTIWAY_DEALS.seed, 'gate');
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;

  /** The player's average value with `hand` against `seats`, over the same flops each time. */
  const simulate = (hand: number, seats: readonly Seat[], spot: ReferenceSpot, stream: string) => {
    const draws = seats.map((seat) => holdingDraw(seat.weights));
    const player = opponentsBefore(spot.place, seats.length);
    // A count between the stored ones plays the policy of the stored count below it.
    const policy = policyOf.get(
      multiwayPolicyName({
        count: OPPONENT_COUNTS[countBracket(seats.length).lower]!,
        line: spot.line,
        place: spot.place,
        depth: spot.depth,
      }),
    )!;
    const game = gameOf(
      spot.place,
      seats.map((seat) => seat.level),
      spot.depth,
      policy,
    );
    const deals = seededRandom(MULTIWAY_DEALS.seed, stream);
    const holdings = HOLDINGS_OF_HAND[hand]!;
    let total = 0;
    let squares = 0;
    let played = 0;
    for (let i = 0; i < DEALS; i++) {
      const flop = flops[i % flops.length]!;
      const dealt = dealCards(flop, holdings[Math.floor(deals() * holdings.length)]!, draws, deals);
      if (!dealt) continue;
      // Opponents' holdings were drawn per seat in order; seat them as drawn.
      const value = playDeal(game, seatDeal(flop, dealt, player));
      total += value;
      squares += value * value;
      played++;
    }
    const mean = total / played;
    return { mean, error: Math.sqrt((squares / played - mean ** 2) / played) };
  };

  const report: Record<Kind, Tally> = Object.fromEntries(
    KINDS.map((k) => [
      k,
      {
        spots: 0,
        answers: 0,
        changed: 0,
        beyondNoise: 0,
        largestGap: 0,
        projectionChanged: 0,
        projectionBeyondNoise: 0,
        projectionLargestGap: 0,
      },
    ]),
  ) as never;
  const rows: GateSpot[] = [];

  for (const kind of KINDS) {
    for (let s = 0; s < SPOTS_PER_KIND; s++) {
      const count = kind === 'between' ? pick([5, 7]) : pick(OPPONENT_COUNTS);
      const hand = Math.floor(random() * HANDS.length);
      const spot: ReferenceSpot = { line: pick(LINES), place: pick(PLACES), depth: pick(DEPTHS) };
      const wide = BANDS.filter((b) => b.to - b.from >= 0.2);
      const seats: Seat[] = Array.from({ length: count }, () => ({
        weights: band(order, 0, 1),
        level: 'default' as AfterFlopLevel,
      }));
      if (kind === 'soft') {
        const { from, to } = pick(BANDS);
        const inBand = band(order, from, to);
        const soft = inBand.map((w) => 0.5 * w + 0.5 * (to - from));
        seats.forEach((_, i) => (seats[i] = { weights: soft, level: 'default' }));
      } else if (kind === 'differing') {
        seats.forEach((_, i) => {
          const { from, to } = pick(wide);
          seats[i] = { weights: band(order, from, to), level: 'default' };
        });
      } else if (kind === 'mixed') {
        const { from, to } = pick(wide);
        seats.forEach(
          (_, i) => (seats[i] = { weights: band(order, from, to), level: pick(AFTER_FLOP_LEVELS) }),
        );
      } else {
        const { from, to } = pick(wide);
        seats.forEach((_, i) => (seats[i] = { weights: band(order, from, to), level: 'default' }));
      }
      const name = `${kind} ${s}`;
      const direct = simulate(hand, seats, spot, `${name} direct`);
      // The app's reading: the projected band for every seat, each level's value averaged by
      // how many seats play it.
      const projected = projectedBand(
        seats.map((seat) => seat.weights),
        order,
      );
      const projectedWeights = band(order, projected.from, projected.to);
      // A count between the stored ones is read straight between its neighbours.
      const { lower, upper, share: upperShare } = countBracket(count);
      const counts = [
        { count: OPPONENT_COUNTS[lower]!, share: 1 - upperShare },
        { count: OPPONENT_COUNTS[upper]!, share: upperShare },
      ].filter((c) => c.share > 0);
      let mean = 0;
      let variance = 0;
      for (const level of AFTER_FLOP_LEVELS) {
        const levelShare = seats.filter((seat) => seat.level === level).length / count;
        if (levelShare === 0) continue;
        for (const stored of counts) {
          const value = simulate(
            hand,
            Array.from({ length: stored.count }, () => ({ weights: projectedWeights, level })),
            spot,
            `${name} projected ${level} ${stored.count}`,
          );
          mean += levelShare * stored.share * value.mean;
          variance += (levelShare * stored.share * value.error) ** 2;
        }
      }
      // The shipped answer: the stored values at the projected band, averaged over the levels.
      const values = storedValues(hand);
      let stored = 0;
      for (const level of AFTER_FLOP_LEVELS) {
        const levelShare = seats.filter((seat) => seat.level === level).length / count;
        if (levelShare === 0) continue;
        const key = {
          opponents: count,
          band: projected,
          line: spot.line,
          place: spot.place,
          level,
        };
        stored += levelShare * multiwayValueAt(values, key, spot.depth);
      }
      const gap = Math.abs(mean - direct.mean);
      const noise = 2 * Math.sqrt(variance + direct.error ** 2);
      const entry = report[kind];
      entry.spots++;
      entry.largestGap = Math.max(entry.largestGap, Math.abs(stored - direct.mean));
      entry.projectionLargestGap = Math.max(entry.projectionLargestGap, gap);
      for (const price of PRICES) {
        entry.answers++;
        const directCalls = direct.mean >= price;
        if (stored >= price !== directCalls) {
          entry.changed++;
          if (Math.abs(direct.mean - price) > 2 * direct.error) entry.beyondNoise++;
        }
        if (mean >= price !== directCalls) {
          entry.projectionChanged++;
          if (gap > noise) entry.projectionBeyondNoise++;
        }
      }
      rows.push({
        kind,
        hand: handKey(HANDS[hand]!),
        opponents: count,
        ...spot,
        band: projected,
        levels: Object.fromEntries(
          AFTER_FLOP_LEVELS.map((level) => [
            level,
            seats.filter((seat) => seat.level === level).length,
          ]),
        ) as Record<AfterFlopLevel, number>,
        direct,
        stored,
        projection: { mean, error: Math.sqrt(variance) },
      });
      console.error(
        `${name}: ${handKey(HANDS[hand]!)} vs ${count}, ${spot.line} ${spot.place} depth ${spot.depth}, band ${projected.from}–${projected.to}: direct ${direct.mean.toFixed(3)} ± ${direct.error.toFixed(3)}, stored ${stored.toFixed(3)}, projection ${mean.toFixed(3)}`,
      );
    }
  }
  const summary = Object.fromEntries(
    KINDS.map((kind) => {
      const t = report[kind];
      return [
        kind,
        {
          spots: t.spots,
          answers: t.answers,
          changed: t.changed,
          changedBeyondNoise: t.beyondNoise,
          largestGap: Number(t.largestGap.toFixed(3)),
          rough: t.beyondNoise / t.answers > ROUGH_SHARE,
          projection: {
            changed: t.projectionChanged,
            changedBeyondNoise: t.projectionBeyondNoise,
            largestGap: Number(t.projectionLargestGap.toFixed(3)),
          },
        },
      ];
    }),
  );
  writeFileSync(
    join(OUT, 'flop/multiway-gate.json'),
    JSON.stringify({ inputs: gateInputs(), summary, spots: rows }, null, 1) + '\n',
  );
  console.log(JSON.stringify(summary, null, 2));
}

/** What the gate measured: the trained multiway policies it read, and its own settings. */
function gateInputs() {
  const policies = JSON.parse(readFileSync(join(OUT, 'multiway-policy.json'), 'utf8')) as {
    fingerprint: string;
  };
  return {
    policies: policies.fingerprint,
    spotsPerKind: SPOTS_PER_KIND,
    deals: DEALS,
    flops: FLOPS,
    prices: PRICES,
    roughShare: ROUGH_SHARE,
  };
}

void main();
