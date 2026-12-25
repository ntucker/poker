/**
 * The multiway part of a hand's after-flop table (part 3 of `docs/plans/opponent-model.md`, "More
 * than one opponent"): the value per flop pot of one of the player's hands against several
 * opponents who all hold a band of the default hand order, by how many there are, the band, the
 * pre-flop line, the player's place in the acting order, the opponents' policy and the depth.
 */
import { dealsOf, handIndex, TOTAL_DEALS } from '../../hands/cards';
import { HOLDINGS_OF_HAND } from '../../hands/holdings';
import type { Band, HandOrder, PerHolding } from '../range';
import {
  AFTER_FLOP_LEVELS,
  DEPTHS,
  betweenDepths,
  LINES,
  PLACES,
  type AfterFlopLevel,
  type Line,
  type Place,
} from './afterFlop';

/**
 * The opponent counts stored. A count between two of them is read straight between them, so
 * the true count still counts: AA wins about 49% all-in against five random hands, 35% against
 * eight.
 */
export const OPPONENT_COUNTS: readonly number[] = [2, 3, 4, 6, 8];

/** The shares of all hands, counted in holdings, a stored band's cuts can sit at. */
export const BAND_GRID: readonly number[] = [0, 0.05, 0.12, 0.25, 0.5, 1];

/** Every stored band: each pair of grid points, the top cut first. */
export const BANDS: readonly Band[] = BAND_GRID.flatMap((from, i) =>
  BAND_GRID.slice(i + 1).map((to) => ({ from, to })),
);

/** The games of one count and band after its all-in value, laid out with depths fastest. */
export const MULTIWAY_GAMES =
  LINES.length * PLACES.length * AFTER_FLOP_LEVELS.length * DEPTHS.length;
/** The numbers stored for one count and band: the all-in value, then each game's. */
export const MULTIWAY_BLOCK = 1 + MULTIWAY_GAMES;
/** How many multiway numbers a hand's table holds. */
export const MULTIWAY_VALUES = OPPONENT_COUNTS.length * BANDS.length * MULTIWAY_BLOCK;

/** Where count `count` and band `band` (places in their lists) start among the numbers. */
export const blockOffset = (count: number, band: number) =>
  (count * BANDS.length + band) * MULTIWAY_BLOCK;

/** Where a game's depths start within its block, after the all-in value. */
export function gameOffset(line: Line, place: Place, level: AfterFlopLevel): number {
  const index =
    (LINES.indexOf(line) * PLACES.length + PLACES.indexOf(place)) * AFTER_FLOP_LEVELS.length +
    AFTER_FLOP_LEVELS.indexOf(level);
  return 1 + index * DEPTHS.length;
}

/** What a multiway value is read for. */
export interface MultiwayKey {
  /** How many opponents are in, from the first to the last of `OPPONENT_COUNTS`. */
  readonly opponents: number;
  /** The band every opponent holds, with both cuts on `BAND_GRID`. */
  readonly band: Band;
  readonly line: Line;
  readonly place: Place;
  readonly level: AfterFlopLevel;
}

/**
 * The value per flop pot of the table's hand in `key`'s spot with `depth` flop pots behind: read
 * straight between the stored depths, from the all-in value at 0, and between the stored counts
 * around `key.opponents`. A band that too few holdings fill for the count has no stored value;
 * it is read as the band with its bottom cut one grid step lower, as many steps as it takes, the
 * same band at both counts read between.
 */
export function multiwayValueAt(values: Float32Array, key: MultiwayKey, depth: number): number {
  const { lower, upper, share } = countBracket(key.opponents);
  const band = storedBand(values, [lower, upper], key.band);
  const game = gameOffset(key.line, key.place, key.level);
  const atCount = (count: number) => {
    const at = blockOffset(count, band);
    return betweenDepths(
      depth,
      () => values[at]!,
      (depthIndex) => values[at + game + depthIndex]!,
    );
  };
  const low = atCount(lower);
  return share === 0 ? low : low + share * (atCount(upper) - low);
}

/**
 * The place in `BANDS` of `band`, widened down the grid until it has values at each of `counts`
 * (places in `OPPONENT_COUNTS`).
 */
function storedBand(values: Float32Array, counts: readonly number[], band: Band): number {
  const from = BAND_GRID.indexOf(band.from);
  let to = BAND_GRID.indexOf(band.to);
  if (from < 0 || to <= from) throw new RangeError(`${band.from}–${band.to} is no stored band`);
  for (; to < BAND_GRID.length; to++) {
    const at = BANDS.findIndex((b) => b.from === BAND_GRID[from] && b.to === BAND_GRID[to]);
    if (counts.every((c) => !Number.isNaN(values[blockOffset(c, at)]))) return at;
  }
  throw new RangeError(
    `no band from ${band.from} holds ${OPPONENT_COUNTS[counts.at(-1)!]} opponents`,
  );
}

/** The places in `OPPONENT_COUNTS` around `opponents`, and how far between them it sits. */
export function countBracket(opponents: number): { lower: number; upper: number; share: number } {
  const last = OPPONENT_COUNTS.length - 1;
  if (!(opponents >= OPPONENT_COUNTS[0]! && opponents <= OPPONENT_COUNTS[last]!)) {
    throw new RangeError(
      `multiway values are for ${OPPONENT_COUNTS[0]} to ${OPPONENT_COUNTS[last]} opponents, not ${opponents}`,
    );
  }
  const upper = OPPONENT_COUNTS.findIndex((c) => c >= opponents);
  if (OPPONENT_COUNTS[upper] === opponents) return { lower: upper, upper, share: 0 };
  const [low, high] = [OPPONENT_COUNTS[upper - 1]!, OPPONENT_COUNTS[upper]!];
  return { lower: upper - 1, upper, share: (opponents - low) / (high - low) };
}

/** The share of weight below which a band's top cut sits, and above which its bottom cut. */
const CUT_WEIGHT = 0.1;

/**
 * The band the opponents' ranges are read as (part 3, "Projection" and "Mixed seats"): for each
 * seat, the points of `order` holding 10% and 90% of its weight, averaged over the seats and
 * rounded to the nearest grid points, never to an empty band.
 */
export function projectedBand(ranges: readonly PerHolding[], order: HandOrder): Band {
  let top = 0;
  let bottom = 0;
  for (const weights of ranges) {
    const [a, b] = weightCuts(weights, order);
    top += a / ranges.length;
    bottom += b / ranges.length;
  }
  const nearest = (share: number) =>
    BAND_GRID.reduce(
      (best, point, i) => (Math.abs(point - share) < Math.abs(BAND_GRID[best]! - share) ? i : best),
      0,
    );
  const from = Math.min(nearest(top), BAND_GRID.length - 2);
  const to = Math.max(nearest(bottom), from + 1);
  return { from: BAND_GRID[from]!, to: BAND_GRID[to]! };
}

/**
 * A weighted range read as one band of `order` (part 3, "Projection"), from the point holding 10%
 * of its weight to the point holding 90%, not rounded to the grid.
 */
export function weightBand(weights: PerHolding, order: HandOrder): Band {
  const [from, to] = weightCuts(weights, order);
  return { from, to };
}

/**
 * The shares of all hands, counted in holdings down `order`, at which `weights` reaches 10% and
 * 90% of its total: within a hand, its holdings' weight counts as spread evenly over it.
 */
function weightCuts(weights: PerHolding, order: HandOrder): [number, number] {
  const total = weights.reduce((sum, w) => sum + w, 0);
  const targets = [CUT_WEIGHT * total, (1 - CUT_WEIGHT) * total];
  const cuts: number[] = [];
  let seen = 0;
  let place = 0;
  for (const hand of order) {
    let weight = 0;
    for (const holding of HOLDINGS_OF_HAND[handIndex(hand)]!) weight += weights[holding]!;
    while (cuts.length < targets.length && seen + weight >= targets[cuts.length]!) {
      const into = weight === 0 ? 0 : (targets[cuts.length]! - seen) / weight;
      cuts.push((place + into * dealsOf(hand)) / TOTAL_DEALS);
    }
    seen += weight;
    place += dealsOf(hand);
  }
  return [cuts[0]!, cuts[1]!];
}

/**
 * How multiway deals are made. Training: `trainingDeals` deals per opponent count, line and
 * place, on `trainingFlops` flops drawn by weight, shared by every depth and training start.
 * Tables: `dealsPerBand` deals per hand, count and band, spread over every flop family by its
 * weight; each is played in every game, so games differ by no dealing noise. A band whose deals
 * fail more than `missingShare` of the time (its holdings too few for every opponent) gets no
 * value.
 */
export const MULTIWAY_DEALS = {
  trainingDeals: 20_000,
  trainingFlops: 400,
  dealsPerBand: 2_000,
  missingShare: 0.5,
  seed: 20261218,
} as const;

/** The layout and dealing of the multiway values: part of the tables' fingerprint. */
export const MULTIWAY_INPUTS = {
  counts: OPPONENT_COUNTS,
  bandGrid: BAND_GRID,
  places: PLACES,
  deals: MULTIWAY_DEALS,
};
