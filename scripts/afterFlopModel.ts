/**
 * The steps `scripts/orders.ts` and `scripts/after-flop.ts` share: dealing every hand pair,
 * training the player's policy on a line's reference ranges, the hand-order scores, and the
 * working table, with the cache that keeps what does not ship.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { handKey, HANDS } from '../src/hands/cards';
import {
  AFTER_FLOP_LEVELS,
  CHECK_AND_CALL,
  DEAL_INPUTS,
  depthBracket,
  DEPTHS,
  fingerprint,
  GAME_INPUTS,
  LINES,
  opponentPolicy,
  ORDER_DEPTH,
  ORDER_LINE,
  POSITIONS,
  referenceRanges,
  startPolicy,
  TRAINING_STARTS,
  type AfterFlopLevel,
  type Line,
  type Position,
  type ReferenceProfile,
  type WorkingTable,
} from '../src/opponents/math/afterFlop';
import { bestOfStarts, type TrainedFromStarts } from '../src/opponents/math/bestResponse';
import {
  cellWeights,
  handPair,
  pairValues,
  valueAgainst,
  type DealCells,
} from '../src/opponents/math/deals';
import { BET_SIZES, type BetSizes, type Game } from '../src/opponents/math/game';
import { policyOf, type Habits, type Policy } from '../src/opponents/math/policy';
import { anyHand, handWeights, type HandOrder } from '../src/opponents/range';
import { dealsFiles, readDeals } from './after-flop-deals';
import { runParts } from './parts';

/** Where generated data that does not ship is kept between runs. */
export const CACHE = join(__dirname, '../node_modules/.cache/outs-after-flop');

/** Every hand pair's deals, from the cache or dealt now on every core (a few minutes). */
export async function loadDeals(): Promise<DealCells[]> {
  const directory = join(CACHE, fingerprint(DEAL_INPUTS));
  const done = join(directory, 'done');
  if (!existsSync(done)) {
    const started = Date.now();
    await runParts<string>(join(__dirname, 'after-flop-deals.ts'), [directory]);
    writeFileSync(done, '');
    console.error(`Dealt in ${((Date.now() - started) / 1000).toFixed(0)} s`);
  }
  return dealsFiles(directory).map(readDeals);
}

/** A game's setup for the player, on a trained policy, in `position` at `depth`. */
export function gameAt(
  player: Policy,
  opponent: Policy,
  position: Position,
  depth: number,
  sizes: BetSizes = BET_SIZES,
): Game {
  return {
    player: { table: player, habits: false },
    opponent: { table: opponent, habits: true },
    playerFirst: position === 'outOfPosition',
    depth,
    sizes,
  };
}

/** One trained policy of the player, and the line, depth and position it is for. */
export interface TrainedPolicy {
  readonly line: Line;
  readonly depth: number;
  readonly position: Position;
  readonly trained: TrainedFromStarts;
}

/** The name `player-policy.json` keeps a policy under. */
export const policyName = ({ line, depth, position }: Omit<TrainedPolicy, 'trained'>) =>
  `${line}/${depth}/${position}`;

/** The policy trained for `line`, `depth` and `position`. */
export function policyFor(
  policies: readonly TrainedPolicy[],
  line: Line,
  depth: number,
  position: Position,
): Policy {
  const found = policies.find(
    (p) => p.line === line && p.depth === depth && p.position === position,
  );
  if (!found) throw new RangeError(`no policy was trained for ${line} at ${depth} ${position}`);
  return found.trained.policy;
}

/**
 * The player's policy for every line, depth and position, trained against the default opponent
 * on the ranges `profile` gives each line and position in `order`, from each training start.
 */
export function trainPolicies(
  deals: readonly DealCells[],
  order: HandOrder,
  profile: ReferenceProfile,
  sizes: BetSizes = BET_SIZES,
): TrainedPolicy[] {
  const opponent = opponentPolicy('default');
  const starts = Object.fromEntries(
    Object.keys(TRAINING_STARTS).map((name) => [
      name,
      startPolicy(name as keyof typeof TRAINING_STARTS),
    ]),
  );
  const trained: TrainedPolicy[] = [];
  for (const line of LINES) {
    for (const position of POSITIONS) {
      const ranges = referenceRanges(line, profile, position);
      const player = handWeights(order, ranges.player);
      const against = handWeights(order, ranges.opponent);
      const weights = cellWeights(
        deals,
        (pair) => player[Math.floor(pair / HANDS.length)]! * against[pair % HANDS.length]!,
      );
      for (const depth of DEPTHS) {
        const game = gameAt(opponent, opponent, position, depth, sizes);
        trained.push({ line, depth, position, trained: bestOfStarts(game, weights, starts) });
      }
    }
  }
  return trained;
}

/** A game where both players check and call: its value is the all-in share. */
export function checkDownGame(): Game {
  const passive = policyOf(() => CHECK_AND_CALL as Habits);
  return gameAt(passive, passive, 'inPosition', DEPTHS.at(-1)!);
}

const workingFile = () => join(CACHE, `working-${fingerprint(GAME_INPUTS)}.json`);

/** Works out the working table (`WorkingTable`) from `deals` and keeps it in the cache. */
export async function writeWorkingTable(deals: readonly DealCells[]): Promise<void> {
  const games = AFTER_FLOP_LEVELS.flatMap((level) =>
    POSITIONS.flatMap((position) => DEPTHS.map((depth) => ({ level, position, depth }))),
  );
  const values = pairValues(
    deals,
    games.map(({ level, position, depth }) => ({
      ...gameAt(opponentPolicy(level), opponentPolicy('default'), position, depth),
      player: { table: opponentPolicy(level), habits: true },
    })),
  );
  const table: WorkingTable = {
    fingerprint: fingerprint(GAME_INPUTS),
    games,
    values: Object.fromEntries(
      HANDS.map((caller, c) => [
        handKey(caller),
        Object.fromEntries(
          HANDS.map((raiser, r) => [
            handKey(raiser),
            Array.from(values.row(handPair(c, r)), (v) => Number(v.toFixed(3))),
          ]),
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

/**
 * Each hand's score for the hand orders (part 1), for each opponent level: its value per flop
 * pot against a random hand at `ORDER_DEPTH`, on `ORDER_LINE`, averaged over the positions.
 */
export function orderScores(
  deals: readonly DealCells[],
  policies: readonly TrainedPolicy[],
  sizes: BetSizes = BET_SIZES,
): Record<AfterFlopLevel, Float64Array> {
  const { lower, upper, share } = depthBracket(ORDER_DEPTH, DEPTHS);
  const around = [lower, upper];
  const games = AFTER_FLOP_LEVELS.flatMap((level) =>
    POSITIONS.flatMap((position) =>
      around.map((depth) =>
        gameAt(
          policyFor(policies, ORDER_LINE, depth, position),
          opponentPolicy(level),
          position,
          depth,
          sizes,
        ),
      ),
    ),
  );
  const values = pairValues(deals, games);
  const against = games.map((_, g) => valueAgainst(values, g, anyHand()));
  return Object.fromEntries(
    AFTER_FLOP_LEVELS.map((level, l) => {
      const score = new Float64Array(HANDS.length);
      POSITIONS.forEach((_, p) => {
        const at = (l * POSITIONS.length + p) * around.length;
        const [shallow, deep] = [against[at]!, against[at + 1]!];
        for (let h = 0; h < HANDS.length; h++) {
          const value = shallow[h]! + share * (deep[h]! - shallow[h]!);
          score[h]! += value / POSITIONS.length;
        }
      });
      return [level, score];
    }),
  ) as Record<AfterFlopLevel, Float64Array>;
}
