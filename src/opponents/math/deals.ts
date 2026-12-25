/**
 * Deals for the after-flop simulation: each deal is a holding of the player's hand, one of the
 * opponent's, and a board, and reaches the game only as its cell (`game.ts`).
 *
 * Deals are made flop by flop, because working out every holding's strength on a flop and all its
 * turns and rivers is the costly part. Flops that differ only by naming the suits differently
 * play alike, so one flop stands for each such family, weighted by its size.
 */
import { HANDS } from '../../hands/cards';
import { pairWeight } from '../range';
import { HOLDINGS, HOLDINGS_OF_HAND } from '../../hands/holdings';
import { cardOf } from '../../hands/math/evaluate';
import { CELLS, cellOf } from './cells';
import { valueTable, type Game } from './game';
import { BLOCKED, FlopStrengths } from './strength';

/** The cards of one deal besides its flop: two holdings (indices in `HOLDINGS`), turn and river. */
export interface Deal {
  readonly mine: number;
  readonly theirs: number;
  readonly turn: number;
  readonly river: number;
}

/** One flop standing for every flop that renames its suits; `weight` counts them. */
export interface FlopFamily {
  readonly cards: readonly [number, number, number];
  readonly weight: number;
}

const SUIT_ORDERS: readonly (readonly number[])[] = (() => {
  const orders: number[][] = [];
  const build = (prefix: number[]) => {
    if (prefix.length === 4) orders.push(prefix);
    for (let suit = 0; suit < 4; suit++) if (!prefix.includes(suit)) build([...prefix, suit]);
  };
  build([]);
  return orders;
})();

/** The 1,755 flop families of the 22,100 flops; weights add up to 22,100. */
export function flopFamilies(): FlopFamily[] {
  const families = new Map<number, FlopFamily>();
  for (let a = 0; a < 52; a++) {
    for (let b = a + 1; b < 52; b++) {
      for (let c = b + 1; c < 52; c++) {
        const key = familyKey([a, b, c]);
        const family = families.get(key);
        families.set(key, { cards: family?.cards ?? [a, b, c], weight: (family?.weight ?? 0) + 1 });
      }
    }
  }
  return [...families.values()];
}

/** The same number for every renaming of `cards`' suits: the smallest sorted code among them. */
function familyKey(cards: readonly number[]): number {
  let best = Infinity;
  for (const order of SUIT_ORDERS) {
    const renamed = cards.map((card) => cardOf(card % 13, order[Math.floor(card / 13)]!));
    renamed.sort((x, y) => x - y);
    best = Math.min(best, (renamed[0]! * 52 + renamed[1]!) * 52 + renamed[2]!);
  }
  return best;
}

/**
 * Tries `tries` deals of player hand `mine` against opponent hand `theirs` (places in `HANDS`) on
 * `flop`, calling `each` with the cell of every deal whose cards do not collide. Each try takes a
 * holding of each hand at random and keeps it only when no card is shared with the other or the
 * flop, so holdings and flop come up as often as they do together in a real deck; the turn and
 * river then come from the cards left.
 */
export function dealCells(
  flop: FlopStrengths,
  mine: number,
  theirs: number,
  tries: number,
  random: () => number,
  each: (cell: number, deal: Deal) => void,
): void {
  const myHoldings = HOLDINGS_OF_HAND[mine]!;
  const theirHoldings = HOLDINGS_OF_HAND[theirs]!;
  const [f0, f1, f2] = flop.cards;
  for (let t = 0; t < tries; t++) {
    const me = myHoldings[Math.floor(random() * myHoldings.length)]!;
    const them = theirHoldings[Math.floor(random() * theirHoldings.length)]!;
    if (flop.flop[me] === BLOCKED || flop.flop[them] === BLOCKED) continue;
    const [a, b] = HOLDINGS[me]!;
    const [c, d] = HOLDINGS[them]!;
    if (a === c || a === d || b === c || b === d) continue;
    const taken = (card: number) =>
      card === a ||
      card === b ||
      card === c ||
      card === d ||
      card === f0 ||
      card === f1 ||
      card === f2;
    let turn: number;
    do turn = Math.floor(random() * 52);
    while (taken(turn));
    let river: number;
    do river = Math.floor(random() * 52);
    while (river === turn || taken(river));
    const deal = { mine: me, theirs: them, turn, river };
    each(cellOfDeal(flop, deal), deal);
  }
}

/** The cell of one deal on `flop`. */
export function cellOfDeal(flop: FlopStrengths, { mine, theirs, turn, river }: Deal): number {
  return cellOf(
    dealStrengths(flop, mine, turn, river),
    dealStrengths(flop, theirs, turn, river),
    resultOf(flop, mine, theirs, turn, river),
  );
}

/** A holding's strength on the flop and turn and class on the river. */
function dealStrengths(
  flop: FlopStrengths,
  holding: number,
  turn: number,
  river: number,
): [number, number, number] {
  return [
    flop.flop[holding]!,
    flop.turn[turn * HOLDINGS.length + holding]!,
    flop.riverClass(holding, turn, river),
  ];
}

/** The showdown from the player's side: 0 loses, 1 splits, 2 wins. */
function resultOf(flop: FlopStrengths, me: number, them: number, turn: number, river: number) {
  const mine = flop.riverScoreOf(me, turn, river);
  const theirs = flop.riverScoreOf(them, turn, river);
  return mine > theirs ? 2 : mine === theirs ? 1 : 0;
}

/** Every ordered pair of hands, player's first: pair p is `HANDS[p / 169]` against `HANDS[p % 169]`. */
export const HAND_PAIRS = HANDS.length * HANDS.length;
/** The pair of player hand `mine` against opponent hand `theirs` (places in `HANDS`). */
export const handPair = (mine: number, theirs: number) => mine * HANDS.length + theirs;

/**
 * The deals of every hand pair, as cells: pair p's cells are `cells[p * capacity]` on, `count[p]`
 * of them.
 */
export interface DealCells {
  readonly cells: Uint32Array;
  readonly count: Uint32Array;
  readonly capacity: number;
}

/** Calls `each` with every hand pair's cells, part by part. */
export function forEachPair(
  deals: readonly DealCells[],
  each: (pair: number, cells: Uint32Array) => void,
): void {
  for (const { cells, count, capacity } of deals) {
    for (let pair = 0; pair < HAND_PAIRS; pair++) {
      const start = pair * capacity;
      each(pair, cells.subarray(start, start + count[pair]!));
    }
  }
}

/** Adds up `weightOf(pair)` for each deal's cell: one weight per cell. */
export function cellWeights(deals: readonly DealCells[], weightOf: (pair: number) => number) {
  const weights = new Float64Array(CELLS);
  forEachPair(deals, (pair, cells) => {
    const weight = weightOf(pair);
    if (weight === 0) return;
    for (let i = 0; i < cells.length; i++) weights[cells[i]!]! += weight;
  });
  return weights;
}

/** Each hand pair's average value per flop pot in each of `width` games, and its deal counts. */
export interface PairValues {
  /** How many deals each pair's averages are over. */
  readonly counts: Float64Array;
  /** Pair `pair`'s average in game `g`. */
  value(pair: number, g: number): number;
  /** Pair `pair`'s averages, one per game. */
  row(pair: number): Float64Array;
}

/**
 * Each hand pair's average value in each of `games`. Every game reads the same deals, so
 * differences between games carry no dealing noise.
 */
export function pairValues(deals: readonly DealCells[], games: readonly Game[]): PairValues {
  const width = games.length;
  const table = new Float32Array(CELLS * width);
  games.forEach((game, g) => {
    const values = valueTable(game);
    for (let cell = 0; cell < CELLS; cell++) table[cell * width + g] = values[cell]!;
  });
  const sums = new Float64Array(HAND_PAIRS * width);
  const counts = new Float64Array(HAND_PAIRS);
  forEachPair(deals, (pair, cells) => {
    const out = pair * width;
    for (let i = 0; i < cells.length; i++) {
      const at = cells[i]! * width;
      for (let g = 0; g < width; g++) sums[out + g]! += table[at + g]!;
    }
    counts[pair]! += cells.length;
  });
  const values = sums.map((sum, i) => sum / counts[Math.floor(i / width)]!);
  return {
    counts,
    value: (pair, g) => values[pair * width + g]!,
    row: (pair) => values.subarray(pair * width, (pair + 1) * width),
  };
}

/**
 * Each hand's value in game `g` against `range` (a weight per hand, as `handWeights` gives):
 * its pairs' averages, weighted by `pairWeight`.
 */
export function valueAgainst(values: PairValues, g: number, range: Float64Array): Float64Array {
  return Float64Array.from(HANDS, (_, mine) => {
    let total = 0;
    let weight = 0;
    HANDS.forEach((_, theirs) => {
      const w = pairWeight(range, mine, theirs);
      total += w * values.value(handPair(mine, theirs), g);
      weight += w;
    });
    return total / weight;
  });
}
