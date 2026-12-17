/**
 * The steps `scripts/orders.ts` and `scripts/after-flop.ts` share: dealing every hand pair,
 * training the player's policy on a line's reference ranges, and averaging a game's values over
 * each hand pair's deals.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { dealsOf, handKey, HANDS, type Hand } from '../src/hands/cards';
import { HOLDINGS_OF_HAND, meetings } from '../src/hands/holdings';
import {
  AFTER_FLOP_INPUTS,
  DEPTHS,
  fingerprint,
  LINES,
  opponentPolicy,
  POSITIONS,
  referenceRanges,
  AFTER_FLOP_LEVELS,
  type AfterFlopLevel,
  ORDER_DEPTH,
  ORDER_LINE,
  REFERENCE_PROFILE,
  type Band,
  type Line,
  type Position,
} from '../src/opponents/math/afterFlop';
import { bestResponse, type Trained } from '../src/opponents/math/bestResponse';
import { cellWeights, HAND_PAIRS, type DealCells } from '../src/opponents/math/deals';
import { BET_SIZES, CELLS, valueTable, type BetSizes, type Game } from '../src/opponents/math/game';
import { policyOf, type Policy } from '../src/opponents/math/policy';
import { band, topShare, type HandOrder } from '../src/opponents/range';
import { readDeals } from './after-flop-deals';
import { runParts } from './parts';

/** What the dealt cells depend on; the cache is keyed by its fingerprint. */
const DEAL_INPUTS = {
  version: AFTER_FLOP_INPUTS.version,
  classCuts: AFTER_FLOP_INPUTS.classCuts,
  drawOuts: AFTER_FLOP_INPUTS.drawOuts,
  drawClass: AFTER_FLOP_INPUTS.drawClass,
  deals: AFTER_FLOP_INPUTS.deals,
};

/** Where generated data that does not ship is kept between runs. */
const CACHE = join(__dirname, '../node_modules/.cache/outs-after-flop');

/** Every hand pair's deals, from the cache or dealt now on every core (a few minutes). */
export async function loadDeals(): Promise<DealCells[]> {
  const directory = join(CACHE, fingerprint(DEAL_INPUTS));
  const manifest = join(directory, 'files.json');
  if (!existsSync(manifest)) {
    const started = Date.now();
    const files = await runParts<string>(join(__dirname, 'after-flop-deals.ts'), [directory]);
    writeFileSync(manifest, JSON.stringify(files));
    console.error(`Dealt in ${((Date.now() - started) / 1000).toFixed(0)} s`);
  }
  return (JSON.parse(readFileSync(manifest, 'utf8')) as string[]).map(readDeals);
}

/** Each hand's weight in a band of `order`: how much of each holding it includes, times holdings. */
export function handWeights(order: HandOrder, { from, to }: Band): Float64Array {
  const included = band(order, from, to);
  return Float64Array.from(HANDS, (hand, h) => included[HOLDINGS_OF_HAND[h]![0]!]! * dealsOf(hand));
}

/** A game's setup for the player in `position` at `depth`. */
export function gameAt(
  player: Policy,
  opponent: Policy,
  position: Position,
  depth: number,
  sizes: BetSizes = BET_SIZES,
): Game {
  return { player, opponent, playerFirst: position === 'outOfPosition', depth, sizes };
}

/** Where a trained policy is kept: one per line, depth and position. */
export const policyKey = (line: Line, depth: number, position: Position) =>
  `${line}/${depth}/${position}`;

/**
 * The player's policy for every line, depth and position, trained against the default opponent
 * on the reference ranges of each line in `order`, starting from the default opponent's own
 * policy.
 */
export function trainPolicies(
  deals: readonly DealCells[],
  order: HandOrder,
  sizes: BetSizes = BET_SIZES,
): Map<string, Trained> {
  const opponent = opponentPolicy('default');
  const trained = new Map<string, Trained>();
  for (const line of LINES) {
    const ranges = referenceRanges(line);
    const player = handWeights(order, ranges.player);
    const against = handWeights(order, ranges.opponent);
    const weights = cellWeights(
      deals,
      (pair) => player[Math.floor(pair / HANDS.length)]! * against[pair % HANDS.length]!,
    );
    for (const depth of DEPTHS) {
      for (const position of POSITIONS) {
        trained.set(
          policyKey(line, depth, position),
          bestResponse(gameAt(opponent, opponent, position, depth, sizes), weights),
        );
      }
    }
  }
  return trained;
}

/**
 * Each hand pair's average value per flop pot in each of `games` (entry pair × games.length + g),
 * and how many deals each pair's average is over. Every game reads the same deals, so differences
 * between games carry no dealing noise.
 */
export function pairValues(
  deals: readonly DealCells[],
  games: readonly Game[],
): { values: Float64Array; counts: Float64Array } {
  const width = games.length;
  const table = new Float32Array(CELLS * width);
  games.forEach((game, g) => {
    const values = valueTable(game);
    for (let cell = 0; cell < CELLS; cell++) table[cell * width + g] = values[cell]!;
  });
  const sums = new Float64Array(HAND_PAIRS * width);
  const counts = new Float64Array(HAND_PAIRS);
  for (const { cells, count, capacity } of deals) {
    for (let pair = 0; pair < HAND_PAIRS; pair++) {
      const out = pair * width;
      const start = pair * capacity;
      for (let i = start; i < start + count[pair]!; i++) {
        const at = cells[i]! * width;
        for (let g = 0; g < width; g++) sums[out + g]! += table[at + g]!;
      }
      counts[pair]! += count[pair]!;
    }
  }
  return { values: sums.map((sum, i) => sum / counts[Math.floor(i / width)]!), counts };
}

/**
 * How much hand `theirs` weighs against hand `mine` in `range` (a weight per hand, as
 * `handWeights` gives): the share of its holdings the range includes, times how often the two
 * hands meet in one deck.
 */
export function pairWeight(range: Float64Array, mine: number, theirs: number): number {
  return (range[theirs]! / dealsOf(HANDS[theirs]!)) * meetings(mine, theirs);
}

/**
 * Each hand's value against an opponent range (a weight per hand, as `handWeights` gives), from
 * `values` with `width` games per pair, in game `g`.
 */
export function valueAgainst(
  values: Float64Array,
  width: number,
  g: number,
  range: Float64Array,
): Float64Array {
  return Float64Array.from(HANDS, (_, mine) => {
    let total = 0;
    let weight = 0;
    HANDS.forEach((_, theirs) => {
      const pair = mine * HANDS.length + theirs;
      const w = pairWeight(range, mine, theirs);
      total += w * values[pair * width + g]!;
      weight += w;
    });
    return total / weight;
  });
}

/** A game where both players check and call: its value is the all-in share. */
export function checkDownGame(): Game {
  const passive = policyOf(() => ({
    first: [1, 0],
    facingCheck: [1, 0],
    facingBet: [0, 1, 0],
    facingRaise: [0, 1],
  }));
  return gameAt(passive, passive, 'inPosition', DEPTHS.at(-1)!);
}

/**
 * The working table (part 3, "Which piece makes which table"): each hand against each hand with
 * both sides on opponent policies, the caller (first hand) on each level and the raiser on the
 * default, by depth and position. Piece C prices calls with it. It depends on no profile and is
 * not shipped, so it is kept in the cache, keyed by the after-flop inputs.
 */
export interface WorkingTable {
  readonly fingerprint: string;
  /** Laid out as `games`: level, then position, then depth fastest. */
  readonly games: readonly { level: AfterFlopLevel; position: Position; depth: number }[];
  /** For each caller hand key, then raiser hand key: one value per game. */
  readonly values: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>>;
}

const workingFile = () => join(CACHE, `working-${fingerprint(AFTER_FLOP_INPUTS)}.json`);

/** Works out the working table from `deals` and keeps it in the cache. */
export async function writeWorkingTable(deals: readonly DealCells[]): Promise<void> {
  const games = AFTER_FLOP_LEVELS.flatMap((level) =>
    POSITIONS.flatMap((position) => DEPTHS.map((depth) => ({ level, position, depth }))),
  );
  const { values } = pairValues(
    deals,
    games.map(({ level, position, depth }) => ({
      ...gameAt(opponentPolicy(level), opponentPolicy('default'), position, depth),
      playerHabits: true,
    })),
  );
  const table: WorkingTable = {
    fingerprint: fingerprint(AFTER_FLOP_INPUTS),
    games,
    values: Object.fromEntries(
      HANDS.map((caller, c) => [
        handKey(caller),
        Object.fromEntries(
          HANDS.map((raiser, r) => {
            const at = (c * HANDS.length + r) * games.length;
            return [
              handKey(raiser),
              Array.from(values.subarray(at, at + games.length), (v) => Number(v.toFixed(3))),
            ];
          }),
        ),
      ]),
    ),
  };
  writeFileSync(workingFile(), JSON.stringify(table));
}

/** The working table, worked out now (a few minutes) when the cache does not hold it. */
export async function loadWorkingTable(): Promise<WorkingTable> {
  if (!existsSync(workingFile())) await writeWorkingTable(await loadDeals());
  return JSON.parse(readFileSync(workingFile(), 'utf8')) as WorkingTable;
}

/** The two stored depths around `ORDER_DEPTH`, and how far between them it sits. */
const upper = DEPTHS.findIndex((d) => d >= ORDER_DEPTH);
const AROUND = [DEPTHS[upper - 1]!, DEPTHS[upper]!] as const;
const BETWEEN = (ORDER_DEPTH - AROUND[0]) / (AROUND[1] - AROUND[0]);

/**
 * Each hand's score for the hand orders (part 1), for each opponent level: its value per flop
 * pot against a random hand at `ORDER_DEPTH`, on `ORDER_LINE`, averaged over the positions.
 */
export function orderScores(
  deals: readonly DealCells[],
  policies: ReadonlyMap<string, Trained>,
  sizes: BetSizes = BET_SIZES,
): Record<AfterFlopLevel, Float64Array> {
  const games = AFTER_FLOP_LEVELS.flatMap((level) =>
    POSITIONS.flatMap((position) =>
      AROUND.map((depth) =>
        gameAt(
          policies.get(policyKey(ORDER_LINE, depth, position))!.policy,
          opponentPolicy(level),
          position,
          depth,
          sizes,
        ),
      ),
    ),
  );
  const { values } = pairValues(deals, games);
  const anyHand = handWeights(HANDS, { from: 0, to: 1 });
  const against = games.map((_, g) => valueAgainst(values, games.length, g, anyHand));
  return Object.fromEntries(
    AFTER_FLOP_LEVELS.map((level, l) => {
      const score = new Float64Array(HANDS.length);
      POSITIONS.forEach((_, p) => {
        const [shallow, deep] = [0, 1].map(
          (d) => against[(l * POSITIONS.length + p) * AROUND.length + d]!,
        );
        for (let h = 0; h < HANDS.length; h++) {
          const value = shallow![h]! + BETWEEN * (deep![h]! - shallow![h]!);
          score[h]! += value / POSITIONS.length;
        }
      });
      return [level, score];
    }),
  ) as Record<AfterFlopLevel, Float64Array>;
}

/** Hands best first by `score`, ties in chart order. */
export const orderBy = (score: ArrayLike<number>): HandOrder =>
  HANDS.map((hand, h) => ({ hand, h }))
    .sort((a, b) => score[b.h]! - score[a.h]! || a.h - b.h)
    .map(({ hand }) => hand);

/**
 * How many hands cross one of the reference profile's cuts between the two orders. An order
 * reaches training only through the ranges those cuts make, so an order whose hands cross no cut
 * trains the same policies: the rounds have converged. Near-tied hands may still swap places.
 */
export function crossing(a: HandOrder, b: HandOrder): number {
  const crossed = new Set<Hand>();
  for (const cut of Object.values(REFERENCE_PROFILE)) {
    const inA = topShare(a, cut);
    const inB = topShare(b, cut);
    HANDS.forEach((hand, h) => {
      const holding = HOLDINGS_OF_HAND[h]![0]!;
      if (inA[holding] !== inB[holding]) crossed.add(hand);
    });
  }
  return crossed.size;
}
