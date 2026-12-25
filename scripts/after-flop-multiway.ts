/**
 * The multiway work of `scripts/afterFlopMultiway.ts`, run once per core with --part i/n:
 *
 *   train <directory>   trains every n-th group (opponent count, line, place) of the player's
 *                       multiway policy and prints one JSON line per depth;
 *   values <directory>  works out the sums of every n-th hand's multiway values, writes them to
 *                       <directory>/values-<i>.bin and prints the file's name.
 *
 * Both read the inputs `afterFlopMultiway.ts` wrote to <directory>/inputs.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { HANDS } from '../src/hands/cards';
import { HOLDINGS, HOLDINGS_OF_HAND } from '../src/hands/holdings';
import { seededRandom } from '../src/hands/math/simulate';
import {
  AFTER_FLOP_LEVELS,
  DEPTHS,
  LINES,
  multiwaySeatings,
  opponentsBefore,
  PLACES,
  startPolicy,
  TRAINING_STARTS,
} from '../src/opponents/math/afterFlop';
import { flopFamilies } from '../src/opponents/math/deals';
import { playDeal, type MultiwayDeal, type MultiwayGame } from '../src/opponents/math/multiway';
import type { Policy } from '../src/opponents/math/policy';
import {
  dealCards,
  reseat,
  seatDeal,
  showdownShare,
  type HoldingDraw,
} from '../src/opponents/math/multiwayDeals';
import { multiwayBestOfStarts } from '../src/opponents/math/multiwayResponse';
import {
  BANDS,
  blockOffset,
  gameOffset,
  MULTIWAY_DEALS,
  MULTIWAY_VALUES,
  OPPONENT_COUNTS,
} from '../src/opponents/math/multiwayTable';
import { FlopStrengths } from '../src/opponents/math/strength';
import type { Band } from '../src/opponents/range';
import {
  allOn,
  drawOf,
  drawsIn,
  flopsByWeight,
  gameOf,
  multiwayPolicyName,
  PART_NUMBERS,
  TRAINING_GROUPS,
  valuesFile,
  type MultiwayInputs,
  tallyOffset,
  type TrainedLine,
} from './afterFlopMultiway';
import { partOf } from './parts';

function train(directory: string, part: number, parts: number) {
  const { order, profile } = readInputs(directory);
  const starts = Object.fromEntries(
    Object.keys(TRAINING_STARTS).map((name) => [
      name,
      startPolicy(name as keyof typeof TRAINING_STARTS),
    ]),
  );
  const groups = TRAINING_GROUPS.filter((_, g) => g % parts === part).map((group) => {
    const { count, line, place } = group;
    // Every seating holds the same bands: deal on the first, then seat by share.
    const seatings = multiwaySeatings(line, profile, place, count).map((seating) => ({
      share: seating.share,
      bands: [seating.player, ...seating.opponents],
    }));
    const drawn = seatings[0]!;
    const mine = drawOf(order, drawn.bands[0]!);
    const opponents = drawn.bands.slice(1).map((range) => drawOf(order, range));
    return {
      ...group,
      seatings,
      mine,
      opponents,
      random: seededRandom(MULTIWAY_DEALS.seed, `train ${count} ${line} ${place}`),
      deals: [] as MultiwayDeal[],
    };
  });
  // One flop's strengths at a time: every group deals on it, then it is dropped, since all the
  // flops' strengths together would not fit in memory.
  const { trainingDeals, trainingFlops } = MULTIWAY_DEALS;
  for (const { cards } of flopsByWeight(flopFamilies(), trainingFlops, 0.5)) {
    const flop = new FlopStrengths(cards);
    for (const { count, place, seatings, mine, opponents, random, deals } of groups) {
      for (let i = 0; i < trainingDeals / trainingFlops; i++) {
        const dealt = dealCards(flop, mine(random), opponents, random);
        if (!dealt) continue;
        // A line with one seating draws nothing for it, so its deals stay as they were.
        const seated =
          seatings.length === 1
            ? dealt
            : reseat(dealt, seatings[0]!.bands, pickSeating(seatings, random).bands);
        deals.push(seatDeal(flop, seated, opponentsBefore(place, count)));
      }
    }
  }
  for (const { count, line, place, deals } of groups) {
    for (const depth of DEPTHS) {
      const game = gameOf(place, allOn(count, 'default'), depth, starts.defaultOpponent!);
      const trained = multiwayBestOfStarts(game, deals, starts);
      const record: TrainedLine = {
        count,
        line,
        place,
        depth,
        policy: Array.from(trained.policy),
        sweeps: trained.sweeps,
        converged: trained.converged,
        start: trained.start,
        values: trained.values,
      };
      console.log(JSON.stringify(record));
    }
  }
}

function values(directory: string, part: number, parts: number) {
  const { order } = readInputs(directory);
  const policies = new Map(
    (JSON.parse(readFileSync(join(directory, 'policies.json'), 'utf8')) as TrainedLine[]).map(
      (p) => [multiwayPolicyName(p), Float64Array.from(p.policy)],
    ),
  );
  const families = flopFamilies();
  const total = families.reduce((sum, { weight }) => sum + weight, 0);
  const hands = HANDS.map((_, h) => h).filter((h) => h % parts === part);
  const sums = new Map(hands.map((h) => [h, new Float64Array(PART_NUMBERS)]));
  const games = tableGames(policies);
  const { dealsPerBand } = MULTIWAY_DEALS;
  const stratumName = (h: number, count: number, range: Band) =>
    `${h} ${count} ${range.from} ${range.to}`;
  // Each stratum's draws sit at evenly spread points through the flops' weights, from its offset.
  const offsets = new Map(
    hands.flatMap((h) =>
      OPPONENT_COUNTS.flatMap((count) =>
        BANDS.map((range) => {
          const name = stratumName(h, count, range);
          return [name, seededRandom(MULTIWAY_DEALS.seed, name)()] as const;
        }),
      ),
    ),
  );
  let from = 0;
  for (const family of families) {
    const to = from + family.weight;
    const flop = new FlopStrengths(family.cards);
    for (const h of hands) {
      const out = sums.get(h)!;
      const holdings = HOLDINGS_OF_HAND[h]!;
      OPPONENT_COUNTS.forEach((count, c) => {
        BANDS.forEach((range, b) => {
          const stratum = stratumName(h, count, range);
          const draws = drawsIn(dealsPerBand, offsets.get(stratum)!, from, to, total);
          if (draws === 0) return;
          const random = seededRandom(MULTIWAY_DEALS.seed, `${stratum} ${family.cards.join(',')}`);
          const opponents = Array<HoldingDraw>(count).fill(drawOf(order, range));
          playStratum({ flop, holdings, opponents, games: games[c]!, draws, random, out, c, b });
        });
      });
    }
    from = to;
  }
  const file = valuesFile(directory, part);
  const all = new Float64Array(hands.length * PART_NUMBERS);
  hands.forEach((h, i) => all.set(sums.get(h)!, i * PART_NUMBERS));
  writeFileSync(file, all);
  console.log(JSON.stringify(file));
}

/** One table game: where its value goes within a block, and the game. */
interface TableGame {
  readonly at: number;
  readonly game: MultiwayGame;
}

/** Every game of each count and place (`[count][place]`), in table order within a block. */
function tableGames(policies: ReadonlyMap<string, Policy>): TableGame[][][] {
  return OPPONENT_COUNTS.map((count) =>
    PLACES.map((place) =>
      LINES.flatMap((line) =>
        AFTER_FLOP_LEVELS.flatMap((level) =>
          DEPTHS.map((depth, d) => ({
            at: gameOffset(line, place, level) + d,
            game: gameOf(
              place,
              allOn(count, level),
              depth,
              policies.get(multiwayPolicyName({ count, line, place, depth }))!,
            ),
          })),
        ),
      ),
    ),
  );
}

/**
 * Plays `draws` deals of one stratum (a hand, the count at place `c` and the band at place `b`)
 * on `flop`, adding each game's value and the all-in share to `out` and counting the deals.
 */
function playStratum({
  flop,
  holdings,
  opponents,
  games,
  draws,
  random,
  out,
  c,
  b,
}: {
  flop: FlopStrengths;
  holdings: readonly number[];
  opponents: readonly HoldingDraw[];
  games: readonly (readonly TableGame[])[];
  draws: number;
  random: () => number;
  out: Float64Array;
  c: number;
  b: number;
}) {
  const block = blockOffset(c, b);
  const tally = tallyOffset(c, b);
  for (let i = 0; i < draws; i++) {
    const mine = holdings[Math.floor(random() * holdings.length)]!;
    // A holding on the flop is a deal this flop never has; only seats left unfilled count
    // against the band.
    if (onFlop(flop, mine)) continue;
    const dealt = dealCards(flop, mine, opponents, random);
    if (!dealt) {
      out[tally + 1]!++;
      continue;
    }
    out[tally]!++;
    PLACES.forEach((place, p) => {
      const seat = opponentsBefore(place, opponents.length);
      const deal = seatDeal(flop, dealt, seat);
      if (p === 0) add(out, block, showdownShare(deal, seat));
      for (const { at, game } of games[p]!) add(out, block + at, playDeal(game, deal));
    });
  }
}

/** Whether `holding` uses a card of `flop`. */
function onFlop(flop: FlopStrengths, holding: number): boolean {
  const [a, b] = HOLDINGS[holding]!;
  return flop.cards.includes(a) || flop.cards.includes(b);
}

/** Adds `value` to the sum at `at` and its square to the sum of squares. */
function add(out: Float64Array, at: number, value: number) {
  out[at]! += value;
  out[MULTIWAY_VALUES + at]! += value * value;
}

/** One of `seatings`, each as often as its share. */
function pickSeating<T extends { share: number }>(seatings: readonly T[], random: () => number): T {
  let u = random();
  for (const seating of seatings) {
    if (u < seating.share) return seating;
    u -= seating.share;
  }
  return seatings[seatings.length - 1]!;
}

function readInputs(directory: string): MultiwayInputs {
  return JSON.parse(readFileSync(join(directory, 'inputs.json'), 'utf8')) as MultiwayInputs;
}

const part = partOf(process.argv, __filename);
if (part) {
  const [mode, directory] = process.argv.slice(2);
  if (mode === 'train') train(directory!, ...part);
  else if (mode === 'values') values(directory!, ...part);
  else throw new Error(`unknown mode ${mode}`);
}
