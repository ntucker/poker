/**
 * The multiway values of the after-flop tables (part 3 of docs/plans/opponent-model.md, "More
 * than one opponent"): the player's policy trained for each opponent count, line, place and
 * depth, then every hand's value against each count and band in every game. The work runs on
 * every core (`after-flop-multiway.ts`) and is kept in the cache, keyed by its inputs, since it
 * takes hours.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { handKey, handOfKey, HANDS } from '../src/hands/cards';
import {
  DEPTHS,
  fingerprint,
  GAME_INPUTS,
  LINES,
  opponentPolicy,
  opponentsBefore,
  PLACES,
  TRAINING_STARTS,
  type ReferenceProfile,
  type AfterFlopLevel,
  type Place,
} from '../src/opponents/math/afterFlop';
import type { FlopFamily } from '../src/opponents/math/deals';
import { BET_SIZES } from '../src/opponents/math/game';
import type { MultiwayGame } from '../src/opponents/math/multiway';
import { holdingDraw, type HoldingDraw } from '../src/opponents/math/multiwayDeals';
import type { Policy } from '../src/opponents/math/policy';
import { band, type Band } from '../src/opponents/range';
import {
  BANDS,
  blockOffset,
  MULTIWAY_BLOCK,
  MULTIWAY_DEALS,
  MULTIWAY_INPUTS,
  MULTIWAY_VALUES,
  OPPONENT_COUNTS,
} from '../src/opponents/math/multiwayTable';
import { CACHE } from './afterFlopModel';
import { runParts } from './parts';

const WORKER = join(__dirname, 'after-flop-multiway.ts');

/** What the parts read: the default order and the profile the training ranges come from. */
export interface MultiwayInputs {
  readonly order: readonly string[];
  readonly profile: ReferenceProfile;
}

/** One trained policy, as a part prints it. */
export interface TrainedLine {
  readonly count: number;
  readonly line: (typeof LINES)[number];
  readonly place: (typeof PLACES)[number];
  readonly depth: number;
  readonly policy: number[];
  readonly sweeps: number;
  readonly converged: boolean;
  readonly start: string;
  readonly values: Record<string, number>;
}

/** The name a policy is kept under. */
export const multiwayPolicyName = ({
  count,
  line,
  place,
  depth,
}: Omit<TrainedLine, 'policy' | 'sweeps' | 'converged' | 'start' | 'values'>) =>
  `${count}/${line}/${place}/${depth}`;

/** Each training group: an opponent count, a line and a place. */
export const TRAINING_GROUPS = OPPONENT_COUNTS.flatMap((count) =>
  LINES.flatMap((line) => PLACES.map((place) => ({ count, line, place }))),
);

/**
 * How many of `n` evenly spread draws through weights totalling `total` land in [from, to): draw
 * k sits at (k + offset) / n of the way through.
 */
export const drawsIn = (n: number, offset: number, from: number, to: number, total: number) =>
  Math.ceil((to / total) * n - offset) - Math.ceil((from / total) * n - offset);

/** Flops for `count` draws, each family as often as `drawsIn` gives it by its weight. */
export function flopsByWeight(families: readonly FlopFamily[], count: number, offset: number) {
  const total = families.reduce((sum, { weight }) => sum + weight, 0);
  let from = 0;
  return families.flatMap((family) => {
    const to = from + family.weight;
    const draws = drawsIn(count, offset, from, to, total);
    from = to;
    return Array<FlopFamily>(draws).fill(family);
  });
}

const drawCache = new WeakMap<readonly string[], Map<string, HoldingDraw>>();
/** A draw from `range` cut from `order`, made once per order and band. */
export function drawOf(order: readonly string[], range: Band): HoldingDraw {
  let draws = drawCache.get(order);
  if (!draws) drawCache.set(order, (draws = new Map()));
  const key = `${range.from}-${range.to}`;
  let draw = draws.get(key);
  if (!draw) draws.set(key, (draw = holdingDraw(band(order.map(handOfKey), range.from, range.to))));
  return draw;
}

/**
 * The multiway game with the player in `place` on `player`, a trained policy, and one opponent
 * on each of `levels`, in acting order around the player.
 */
export function gameOf(
  place: Place,
  levels: readonly AfterFlopLevel[],
  depth: number,
  player: Policy,
): MultiwayGame {
  const seat = opponentsBefore(place, levels.length);
  const seats = Array.from({ length: levels.length + 1 }, (_, s) =>
    s === seat
      ? { table: player, habits: false }
      : { table: opponentPolicy(levels[s < seat ? s : s - 1]!), habits: true },
  );
  return { seats, player: seat, depth, sizes: BET_SIZES };
}

/** `count` opponents all on `level`. */
export const allOn = (count: number, level: AfterFlopLevel): AfterFlopLevel[] =>
  Array<AfterFlopLevel>(count).fill(level);

/** Where a part's value sums are written. */
export const valuesFile = (directory: string, part: number) =>
  join(directory, `values-${part}.bin`);

/**
 * Per hand: the sum and sum of squares of every multiway value, and for each count and band how
 * many deals were played and how many could not be dealt.
 */
export const PART_NUMBERS = 2 * MULTIWAY_VALUES + 2 * OPPONENT_COUNTS.length * BANDS.length;

/**
 * Where a hand's sums keep count `count` and band `band`'s tally (places in their lists): deals
 * played, then deals whose opponent seats could not all be filled.
 */
export const tallyOffset = (count: number, band: number) =>
  2 * MULTIWAY_VALUES + 2 * (count * BANDS.length + band);

/** The multiway part of the tables: trained policies, each hand's values, and their noise. */
export interface Multiway {
  readonly policies: readonly TrainedLine[];
  /** Each hand's multiway values by hand key, NaN for a band too narrow for its count. */
  readonly values: ReadonlyMap<string, Float64Array>;
  /** Each value's standard error, laid out as `values`. */
  readonly errors: ReadonlyMap<string, Float64Array>;
  /** Count and band pairs with no value for at least one hand, as "count from–to". */
  readonly missing: readonly string[];
}

/** The multiway values for `order` and `profile`, from the cache or worked out now (hours). */
export async function loadMultiway(
  order: readonly string[],
  profile: ReferenceProfile,
): Promise<Multiway> {
  const { directory, policies } = await loadMultiwayPolicies(order, profile);
  const sumsFile = join(directory, 'values.bin');
  if (!existsSync(sumsFile)) {
    const started = Date.now();
    const files = await runParts<string>(WORKER, ['values', directory]);
    writeFileSync(sumsFile, mergeParts(files.length, directory));
    for (const file of files) rmSync(file);
    console.error(`Worked out multiway values in ${seconds(started)} s`);
  }
  return { policies, ...readSums(sumsFile) };
}

/**
 * The player's multiway policies for `order` and `profile`, from the cache or trained now, and
 * the cache directory that keeps them.
 */
export async function loadMultiwayPolicies(
  order: readonly string[],
  profile: ReferenceProfile,
): Promise<{ directory: string; policies: TrainedLine[] }> {
  const inputs: MultiwayInputs = { order, profile };
  const directory = join(
    CACHE,
    `multiway-${fingerprint({ ...GAME_INPUTS, multiway: MULTIWAY_INPUTS, starts: TRAINING_STARTS, ...inputs })}`,
  );
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'inputs.json'), JSON.stringify(inputs));
  const policiesFile = join(directory, 'policies.json');
  if (!existsSync(policiesFile)) {
    const started = Date.now();
    const trained = await runParts<TrainedLine>(WORKER, ['train', directory]);
    trained.sort((a, b) => multiwayPolicyName(a).localeCompare(multiwayPolicyName(b)));
    writeFileSync(policiesFile, JSON.stringify(trained));
    console.error(`Trained multiway policies in ${seconds(started)} s`);
  }
  const policies = JSON.parse(readFileSync(policiesFile, 'utf8')) as TrainedLine[];
  return { directory, policies };
}

/** The parts' sums in `HANDS` order: part i holds every hand h with h % parts === i. */
function mergeParts(parts: number, directory: string): Float64Array {
  const all = new Float64Array(HANDS.length * PART_NUMBERS);
  for (let part = 0; part < parts; part++) {
    const bytes = readFileSync(valuesFile(directory, part));
    const sums = new Float64Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 8);
    let i = 0;
    for (let h = part; h < HANDS.length; h += parts) {
      all.set(sums.subarray(i * PART_NUMBERS, (i + 1) * PART_NUMBERS), h * PART_NUMBERS);
      i++;
    }
  }
  return all;
}

/** Each hand's averages and standard errors from the sums, and the bands left without values. */
function readSums(file: string): Omit<Multiway, 'policies'> {
  const bytes = readFileSync(file);
  const all = new Float64Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 8);
  const values = new Map<string, Float64Array>();
  const errors = new Map<string, Float64Array>();
  const missing = new Set<string>();
  HANDS.forEach((hand, h) => {
    const sums = all.subarray(h * PART_NUMBERS, (h + 1) * PART_NUMBERS);
    const mean = new Float64Array(MULTIWAY_VALUES);
    const error = new Float64Array(MULTIWAY_VALUES);
    OPPONENT_COUNTS.forEach((count, c) => {
      BANDS.forEach((range, b) => {
        const tally = tallyOffset(c, b);
        const [played, failed] = [sums[tally]!, sums[tally + 1]!];
        const none = played === 0 || failed / (played + failed) > MULTIWAY_DEALS.missingShare;
        if (none) missing.add(`${count} ${range.from}–${range.to}`);
        const start = blockOffset(c, b);
        for (let i = start; i < start + MULTIWAY_BLOCK; i++) {
          const average = sums[i]! / played;
          mean[i] = none ? NaN : average;
          error[i] = none
            ? NaN
            : Math.sqrt(Math.max(0, sums[MULTIWAY_VALUES + i]! / played - average ** 2) / played);
        }
      });
    });
    values.set(handKey(hand), mean);
    errors.set(handKey(hand), error);
  });
  return { values, errors, missing: [...missing] };
}

/**
 * The standard errors of the values by depth (0 is all-in): their median, the share at or under
 * 0.05 pots, and the largest, over every hand, count, band and game that has a value.
 */
export function errorSummary(errors: ReadonlyMap<string, Float64Array>) {
  const byDepth = [0, ...DEPTHS].map(() => [] as number[]);
  for (const error of errors.values()) {
    error.forEach((e, i) => {
      if (Number.isNaN(e)) return;
      // Within a block: the all-in value, then each game's depths in order (`gameOffset`).
      const within = i % MULTIWAY_BLOCK;
      byDepth[within === 0 ? 0 : 1 + ((within - 1) % DEPTHS.length)]!.push(e);
    });
  }
  return Object.fromEntries(
    [0, ...DEPTHS].map((depth, d) => {
      const sorted = byDepth[d]!.sort((a, b) => a - b);
      const round = (x: number) => Number(x.toFixed(3));
      return [
        depth,
        {
          median: round(sorted[sorted.length >> 1]!),
          within5Hundredths: round(sorted.filter((e) => e <= 0.05).length / sorted.length),
          largest: round(sorted.at(-1)!),
        },
      ];
    }),
  );
}

const seconds = (started: number) => ((Date.now() - started) / 1000).toFixed(0);
