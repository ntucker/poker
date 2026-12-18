/**
 * Prints, as Markdown, the review sheet of the after-flop tables and the spikes piece B of
 * docs/plans/opponent-model.md asks for: values of sample hands, the opponent policies, the
 * player's policy, the in-position diagnostic, depths past the deepest stored one, other bet
 * sizes, dealing noise and file sizes. Run it after scripts/after-flop.ts.
 *
 *   npx tsx scripts/after-flop-report.ts > report.md
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import { handIndex, handKey, handOfKey, HANDS } from '../src/hands/cards';
import { HOLDINGS, meetings } from '../src/hands/holdings';
import { seededRandom } from '../src/hands/math/simulate';
import {
  AFTER_FLOP_LEVELS,
  DEALS,
  DEPTHS,
  LINES,
  OPPONENT_HABITS,
  opponentPolicy,
  POSITIONS,
  REFERENCE_CUTS,
  REFERENCE_PROFILE,
  valueAgainstRange,
  type AfterFlopTable,
  type Line,
  type Position,
  type TableKey,
} from '../src/opponents/math/afterFlop';
import {
  dealCells,
  flopFamilies,
  forEachPair,
  pairValues,
  valueAgainst,
  type DealCells,
} from '../src/opponents/math/deals';
import { valueTable, type BetSizes } from '../src/opponents/math/game';
import { FlopStrengths, STREETS } from '../src/opponents/math/strength';
import { anyHand, crossing, handWeights, orderBy, type HandOrder } from '../src/opponents/range';
import {
  gameAt,
  loadDeals,
  orderScores,
  policyFor,
  policyName,
  trainPolicies,
  type TrainedPolicy,
} from './afterFlopModel';

const OUT = join(__dirname, '../src/opponents/math');
const SAMPLE = 'AA KK QQ TT 77 44 22 AKs AKo AQo AJs KQs QJs JTs T9s 87s 65s A5s K9o QJo J8o 72o';
const sample = SAMPLE.split(' ').map((key) => handIndex(handOfKey(key)));
/** The raiser the sheet values hands against: the top 8% of the default order. */
const RAISER = 0.08;

const tables = HANDS.map(
  (hand) =>
    JSON.parse(readFileSync(join(OUT, 'flop', `${handKey(hand)}.json`), 'utf8')) as AfterFlopTable,
);
const orders = JSON.parse(readFileSync(join(OUT, 'orders.json'), 'utf8')) as {
  orders: Record<string, { order: string[] }>;
};
const order: HandOrder = orders.orders.default!.order.map(handOfKey);
const raiser = handWeights(order, { from: 0, to: RAISER });

const f2 = (x: number) => x.toFixed(2);
const row = (cells: readonly (string | number)[]) => `| ${cells.join(' | ')} |`;
const table = (head: readonly string[], rows: readonly (readonly (string | number)[])[]) =>
  [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n');

/** A hand's value per flop pot against a range (a weight per hand), from the shipped tables. */
const fromTables = (mine: number, range: Float64Array, key: TableKey, depth: number) =>
  valueAgainstRange(tables[mine]!, range, key, depth);

function sampleValues() {
  const head = ['Hand'];
  const spots: [Float64Array, Line, number, Position][] = [];
  for (const [range, line, name] of [
    [anyHand(), 'unraised', 'random hand'],
    [raiser, 'calledRaise', 'top-8% raiser'],
  ] as const) {
    for (const depth of [10, 40]) {
      for (const position of POSITIONS) {
        head.push(`vs ${name}, ${depth} pots, ${position === 'inPosition' ? 'IP' : 'OOP'}`);
        spots.push([range, line, depth, position]);
      }
    }
  }
  return table(
    head,
    sample.map((h) => [
      handKey(HANDS[h]!),
      ...spots.map(([range, line, depth, position]) =>
        f2(fromTables(h, range, { line, position, level: 'default' }, depth)),
      ),
    ]),
  );
}

function opponentPolicies() {
  const pct = (xs: readonly number[]) => xs.map((x) => Math.round(x * 100)).join(' / ');
  return AFTER_FLOP_LEVELS.map((level) => {
    const rows = Object.entries(OPPONENT_HABITS[level]).map(([name, habits]) => [
      name,
      pct(habits.first),
      pct(habits.facingCheck),
      pct(habits.facingBet),
      pct(habits.facingRaise),
    ]);
    return `**${level}**\n\n${table(
      [
        'Class',
        'First: check / bet %',
        'Facing check: check / bet %',
        'Facing bet: fold / call / raise %',
        'Facing raise: fold / call %',
      ],
      rows,
    )}`;
  }).join('\n\n');
}

function playerPolicies() {
  const file = JSON.parse(readFileSync(join(OUT, 'player-policy.json'), 'utf8')) as {
    policies: Record<string, Record<string, unknown>>;
  };
  const out: string[] = [];
  for (const line of ['unraised', 'calledRaise'] as const) {
    for (const position of POSITIONS) {
      const policy = file.policies[policyName({ line, depth: 16, position })]! as Record<
        string,
        Record<string, Record<string, unknown>>
      >;
      const strengths = Object.keys(policy.flop!);
      const situations = Object.keys(policy.flop![strengths[0]!]!);
      const rows = strengths.map((s) => [
        s,
        ...STREETS.map((street) => {
          const actions = policy[street]?.[s];
          if (!actions) return '–';
          // A raise follows only the player's own bet; out of position, a bet to face follows
          // only its own check. A situation its own first choice rules out shows as –.
          const bets = actions[situations[0]!] === 'bet';
          const reached = [true, position === 'inPosition' || !bets, bets];
          return situations
            .map((situation, i) => (reached[i] ? String(actions[situation]) : '–'))
            .join(', ');
        }),
      ]);
      out.push(
        `**${line}, 16 pots, ${position}** (${situations.join(', ')})\n\n` +
          table(['Class', 'Flop', 'Turn', 'River'], rows),
      );
    }
  }
  return out.join('\n\n');
}

function inPositionDiagnostic() {
  let worse = 0;
  let total = 0;
  let most = 0;
  const where = new Map<string, number>();
  for (const line of LINES) {
    for (const level of AFTER_FLOP_LEVELS) {
      for (const depth of DEPTHS) {
        HANDS.forEach((_, h) => {
          const [ip, oop] = POSITIONS.map((position) =>
            fromTables(h, anyHand(), { line, position, level }, depth),
          ) as [number, number];
          total++;
          if (ip < oop) {
            worse++;
            most = Math.max(most, oop - ip);
            where.set(`${depth}`, (where.get(`${depth}`) ?? 0) + 1);
          }
        });
      }
    }
  }
  const byDepth = [...where].map(([depth, n]) => `${n} at ${depth} pots`).join(', ');
  return `In position is worth less than out of position against a random hand in ${worse} of ${total} cases (hand, line, level, depth): ${byDepth}. The largest shortfall is ${most.toFixed(3)} pots.`;
}

/** Values at depths past the deepest stored one, played with the deepest stored policy. */
function pastDeepest(deals: readonly DealCells[], policies: readonly TrainedPolicy[]) {
  const deepest = DEPTHS.at(-1)!;
  const rows: string[][] = [];
  for (const [line, range, name] of [
    ['unraised', anyHand(), 'random hand'],
    ['calledRaise', raiser, 'top-8% raiser'],
  ] as const) {
    for (const position of POSITIONS) {
      const policy = policyFor(policies, line, deepest, position);
      const games = [deepest, 40, 64].map((depth) =>
        gameAt(policy, opponentPolicy('default'), position, depth),
      );
      const values = pairValues(deals, games);
      const [at32, at40, at64] = games.map((_, g) => valueAgainst(values, g, range));
      const most = (other: Float64Array) =>
        Math.max(...HANDS.map((_, h) => Math.abs(other[h]! - at32![h]!)));
      rows.push([line, name, position, most(at40!).toFixed(3), most(at64!).toFixed(3)]);
    }
  }
  return table(
    ['Line', 'Against', 'Position', 'Largest change at 40 pots', 'Largest change at 64 pots'],
    rows,
  );
}

/** What moves when bets are 1/2 or 1 pot instead of 2/3. */
function otherSizes(deals: readonly DealCells[]) {
  const shipped = orderScores(deals, trainPolicies(deals, order, REFERENCE_PROFILE)).default;
  const rows: string[][] = [];
  for (const bet of [0.5, 1]) {
    const sizes: BetSizes = { bet, raiseTimes: 3 };
    const policies = trainPolicies(deals, order, REFERENCE_PROFILE, sizes);
    const score = orderScores(deals, policies, sizes).default;
    const moved = orderBy(score);
    const largest = Math.max(...HANDS.map((_, h) => Math.abs(score[h]! - shipped[h]!)));
    rows.push([
      `${bet} pot`,
      String(crossing(order, moved, REFERENCE_CUTS)),
      largest.toFixed(3),
      sample
        .slice(0, 8)
        .map((h) => `${handKey(HANDS[h]!)} ${f2(shipped[h]!)}→${f2(score[h]!)}`)
        .join(', '),
    ]);
  }
  return table(
    [
      'Bet size',
      'Hands crossing a reference cut of the default order',
      'Largest change in an order score (pots)',
      'Order scores, 2/3 pot → this size',
    ],
    rows,
  );
}

/** The standard error of each hand pair's stored value, and of a value against a random hand. */
function noise(deals: readonly DealCells[], policies: readonly TrainedPolicy[]) {
  const rows: string[][] = [];
  for (const depth of [1, 8, 32]) {
    const values = valueTable(
      gameAt(
        policyFor(policies, 'unraised', depth, 'inPosition'),
        opponentPolicy('default'),
        'inPosition',
        depth,
      ),
    );
    const n = HANDS.length ** 2;
    const [sum, squares, count] = [0, 1, 2].map(() => new Float64Array(n)) as [
      Float64Array,
      Float64Array,
      Float64Array,
    ];
    forEachPair(deals, (pair, cells) => {
      for (let i = 0; i < cells.length; i++) {
        const v = values[cells[i]!]!;
        sum[pair]! += v;
        squares[pair]! += v * v;
      }
      count[pair]! += cells.length;
    });
    const errors = Array.from(sum, (s, p) =>
      Math.sqrt((squares[p]! / count[p]! - (s / count[p]!) ** 2) / count[p]!),
    );
    const sorted = [...errors].sort((a, b) => a - b);
    const againstAny = HANDS.map((_, h) => {
      let weight = 0;
      let variance = 0;
      HANDS.forEach((__, g) => {
        const w = meetings(h, g);
        weight += w;
        variance += (w * errors[h * HANDS.length + g]!) ** 2;
      });
      return Math.sqrt(variance) / weight;
    });
    rows.push([
      String(depth),
      sorted[Math.floor(n / 2)]!.toFixed(3),
      sorted[Math.floor(n * 0.95)]!.toFixed(3),
      sorted.at(-1)!.toFixed(3),
      Math.max(...againstAny).toFixed(4),
    ]);
  }
  return table(
    [
      'Depth (pots)',
      'Pair error, median',
      'Pair error, 95th percentile',
      'Pair error, largest',
      'Against a random hand, largest',
    ],
    rows,
  );
}

/** Hand pairs whose holdings differ by suits: blockers and shared flush suits. */
const SUIT_PAIRS = [
  ['AKs', 'QJs'],
  ['AKs', 'AQs'],
  ['AA', 'KK'],
  ['KK', 'AKs'],
  ['T9s', '87s'],
  ['AKo', 'KQo'],
] as const;

/** The suits of two holdings as letters in order of first appearance, such as "ab/ab". */
function suitPattern(mine: number, theirs: number): string {
  const names = new Map<number, string>();
  const name = (card: number) => {
    const suit = Math.floor(card / 13);
    if (!names.has(suit)) names.set(suit, 'abcd'[names.size]!);
    return names.get(suit)!;
  };
  const [a, b] = HOLDINGS[mine]!;
  const [c, d] = HOLDINGS[theirs]!;
  return `${name(a)}${name(b)}/${name(c)}${name(d)}`;
}

/**
 * The error of counting a hand's holdings as equal (part 3): for hand pairs where suits matter,
 * the value of each suit pattern of the two holdings beside the pooled value the tables store,
 * all-in and with the player's unraised in-position policy at 8 and 32 pots. Deals on every
 * fifth flop family, 10 tries per flop.
 */
function suitError(policies: readonly TrainedPolicy[]) {
  const depths = [8, 32] as const;
  const tablesAt = depths.map((depth) =>
    valueTable(
      gameAt(
        policyFor(policies, 'unraised', depth, 'inPosition'),
        opponentPolicy('default'),
        'inPosition',
        depth,
      ),
    ),
  );
  const pairs = SUIT_PAIRS.map(([mine, theirs]) => ({
    mine: handIndex(handOfKey(mine)),
    theirs: handIndex(handOfKey(theirs)),
    // Per suit pattern: deals, then sums of the all-in share and the value at each depth.
    sums: new Map<string, number[]>(),
  }));
  const random = seededRandom(DEALS.seed, 'suit-error');
  flopFamilies()
    .filter((_, i) => i % 5 === 0)
    .forEach(({ cards, weight }) => {
      const flop = new FlopStrengths(cards);
      for (const { mine, theirs, sums } of pairs) {
        dealCells(flop, mine, theirs, weight * 10, random, (cell, deal) => {
          const key = suitPattern(deal.mine, deal.theirs);
          const sum = sums.get(key) ?? [0, 0, 0, 0];
          sum[0]! += 1;
          sum[1]! += (cell % 3) / 2;
          tablesAt.forEach((values, d) => (sum[2 + d]! += values[cell]!));
          sums.set(key, sum);
        });
      }
    });
  const rows: string[][] = [];
  let largest = [0, 0, 0];
  for (const { mine, theirs, sums } of pairs) {
    const all = [...sums.values()].reduce((a, b) => a.map((x, i) => x + b[i]!));
    const pooled = all.slice(1).map((x) => x / all[0]!);
    for (const [pattern, sum] of [...sums].sort(([a], [b]) => a.localeCompare(b))) {
      const means = sum.slice(1).map((x) => x / sum[0]!);
      largest = largest.map((most, i) => Math.max(most, Math.abs(means[i]! - pooled[i]!)));
      rows.push([
        `${handKey(HANDS[mine]!)} v ${handKey(HANDS[theirs]!)}`,
        pattern,
        `${sum[0]} (${Math.round((100 * sum[0]!) / all[0]!)}%)`,
        ...means.map(
          (m, i) =>
            `${m.toFixed(3)} (${m - pooled[i]! >= 0 ? '+' : ''}${(m - pooled[i]!).toFixed(3)})`,
        ),
      ]);
    }
  }
  return (
    table(
      [
        'Pair',
        'Suits (player/opponent)',
        'Deals (share)',
        'All-in share (vs pooled)',
        'Value at 8 pots (vs pooled)',
        'Value at 32 pots (vs pooled)',
      ],
      rows,
    ) +
    `\n\nLargest gap from the pooled value: ${largest[0]!.toFixed(3)} all-in, ${largest[1]!.toFixed(3)} pots at 8 pots behind, ${largest[2]!.toFixed(3)} pots at 32.`
  );
}

function fileSizes() {
  const files = readdirSync(join(OUT, 'flop')).filter((f) => f !== 'index.json');
  const sizes = files.map((f) => {
    const bytes = readFileSync(join(OUT, 'flop', f));
    return { raw: bytes.length, gzip: gzipSync(bytes).length };
  });
  const kb = (b: number) => `${Math.round(b / 1024)} KB`;
  const raw = sizes.reduce((s, x) => s + x.raw, 0);
  const gz = sizes.map((x) => x.gzip);
  return `${files.length} hand files, ${kb(raw)} in all before compression. Compressed (gzip): ${kb(Math.min(...gz))} to ${kb(Math.max(...gz))} each, against the 450 KB target.`;
}

async function main() {
  const deals = await loadDeals();
  const policies = trainPolicies(deals, order, REFERENCE_PROFILE);
  const sections: [string, string][] = [
    ['Value per flop pot (default opponent)', sampleValues()],
    ['Opponent policies', opponentPolicies()],
    ["The player's policy (4 of its 60)", playerPolicies()],
    ['In-position diagnostic', inPositionDiagnostic()],
    ['Depths past 32 pots', pastDeepest(deals, policies)],
    ['Bets of 1/2 and 1 pot', otherSizes(deals)],
    ['Dealing noise (standard error, pots)', noise(deals, policies)],
    ['Suits and blockers (error of pooling holdings)', suitError(policies)],
    ['File sizes', fileSizes()],
  ];
  console.log(sections.map(([title, body]) => `### ${title}\n\n${body}`).join('\n\n'));
}

void main();
