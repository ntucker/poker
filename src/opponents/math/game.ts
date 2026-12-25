/**
 * The heads-up after-flop game of part 3 of `docs/plans/opponent-model.md`, played exactly over
 * every action both policies can take. Chips are counted in pots at the flop: the flop pot is 1.
 *
 * A deal reaches the game only as its cell (`cells.ts`). Policies see nothing else, so a deal's
 * value is the value of its cell, and `valueTable` works out every cell's value once.
 */
import { cellWidth, pairOffset, STREET_STRENGTHS } from './cells';
import {
  BET,
  CALL,
  CHECK,
  FACING_BET,
  FACING_CHECK,
  FACING_RAISE,
  FIRST,
  FOLD,
  RAISE,
  actionChance,
  creditedActions,
  type SeatPolicy,
  type Spot,
} from './policy';
import { STREETS, strengthAt } from './strength';

/** Bet and raise sizes: a bet is a share of the pot; a raise is to that many times the bet. */
export interface BetSizes {
  readonly bet: number;
  readonly raiseTimes: number;
}
/** Part 3's sizes: bets of 2/3 of the pot, raises to 3 times the bet. */
export const BET_SIZES: BetSizes = { bet: 2 / 3, raiseTimes: 3 };

/**
 * A street's bet and raise from a pot of `pot` with `stack` behind each seat: capped at the
 * stack, with the full sizes they would have uncapped. A raise is open only where it adds chips.
 */
export function streetSizes(pot: number, stack: number, sizes: BetSizes) {
  const fullBet = sizes.bet * pot;
  const fullRaise = sizes.raiseTimes * fullBet;
  const bet = Math.min(fullBet, stack);
  const raise = Math.min(sizes.raiseTimes * bet, stack);
  return { bet, raise, fullBet, fullRaise, canRaise: raise > bet };
}

/**
 * A call's price (the call over the pot after it) as a share of its price at the full sizes,
 * at most 1: what `Spot.price` holds when a bet or raise was capped by the stack.
 */
export const priceShare = (
  call: number,
  potAfter: number,
  fullCall: number,
  fullPotAfter: number,
) => Math.min(1, call / potAfter / (fullCall / fullPotAfter));

/** Seat 0 acts first on every street (out of position); seat 1 acts last. */
export type Seat = 0 | 1;

/** One step of a street: a seat acting at a spot, with the actions this step stands for. */
export interface Step extends Spot {
  readonly seat: Seat;
  /**
   * The policy's action indices this step takes: usually one, but a call where no raise is
   * possible also takes the raise's chance.
   */
  readonly actions: readonly number[];
}

/** One way a street can be played out, and the chips each seat put in on it. */
export interface StreetPath {
  readonly steps: readonly Step[];
  /** The seat that folded, or undefined when both go on to the next street or the showdown. */
  readonly folder: Seat | undefined;
  readonly put: readonly [number, number];
}

/**
 * Every way a street can go from a pot of `pot` with `stack` behind each seat. Bets and raises
 * are capped at the stack; a seat facing an all-in bet may only fold or call. With nothing
 * behind, nobody acts.
 */
export function streetPaths(pot: number, stack: number, sizes: BetSizes): StreetPath[] {
  if (stack <= 0) return [{ steps: [], folder: undefined, put: [0, 0] }];
  const { bet, raise, canRaise } = streetSizes(pot, stack, sizes);
  const { bet: share, raiseTimes: times } = sizes;
  // The full sizes' call and pot are taken with a pot of 1: they scale with the pot, so the
  // ratio of the two prices does not depend on it.
  const prices = [
    1,
    1,
    priceShare(bet, pot + 2 * bet, share, 1 + 2 * share),
    priceShare(raise - bet, pot + 2 * raise, (times - 1) * share, 1 + 2 * times * share),
  ];
  const step = (seat: Seat, situation: number, action: number): Step => {
    const spot = { situation, price: prices[situation]!, canRaise };
    return { seat, ...spot, actions: creditedActions(spot, action) };
  };
  /** What follows `bettor` betting after `before`: the other seat answers. */
  const answers = (before: Step[], bettor: Seat): StreetPath[] => {
    const caller: Seat = bettor === 0 ? 1 : 0;
    const put = (bettorPut: number, callerPut: number): [number, number] =>
      bettor === 0 ? [bettorPut, callerPut] : [callerPut, bettorPut];
    const paths: StreetPath[] = [
      { steps: [...before, step(caller, FACING_BET, FOLD)], folder: caller, put: put(bet, 0) },
      {
        steps: [...before, step(caller, FACING_BET, CALL)],
        folder: undefined,
        put: put(bet, bet),
      },
    ];
    if (canRaise) {
      const raised = [...before, step(caller, FACING_BET, RAISE)];
      paths.push(
        {
          steps: [...raised, step(bettor, FACING_RAISE, FOLD)],
          folder: bettor,
          put: put(bet, raise),
        },
        {
          steps: [...raised, step(bettor, FACING_RAISE, CALL)],
          folder: undefined,
          put: put(raise, raise),
        },
      );
    }
    return paths;
  };
  const checked = step(0, FIRST, CHECK);
  return [
    {
      steps: [checked, step(1, FACING_CHECK, CHECK)],
      folder: undefined,
      put: [0, 0],
    },
    ...answers([checked, step(1, FACING_CHECK, BET)], 1),
    ...answers([step(0, FIRST, BET)], 0),
  ];
}

/** Who plays the game: each seat's policy, and the chips behind each at the flop, in pots. */
export interface Game {
  readonly player: SeatPolicy;
  readonly opponent: SeatPolicy;
  /** Whether the player acts first on every street (out of position). */
  readonly playerFirst: boolean;
  /** Chips behind each player at the flop, in flop pots. */
  readonly depth: number;
  readonly sizes: BetSizes;
}

/** The seat the player sits in. */
export const playerSeat = (game: Game): Seat => (game.playerFirst ? 0 : 1);

/** The chance `step` happens on `street` for a seat of that strength playing `seat`. */
export const stepChance = (seat: SeatPolicy, street: number, strength: number, step: Step) =>
  actionChance(seat, street, strength, step, step.actions[0]!);

/**
 * The chance of `path` on `street` when the player holds `mine` and the opponent `theirs`
 * (strengths), leaving out step `skip` when given.
 */
export function pathChance(
  game: Game,
  street: number,
  path: StreetPath,
  mine: number,
  theirs: number,
  skip?: number,
): number {
  const me = playerSeat(game);
  let chance = 1;
  path.steps.forEach((step, i) => {
    if (i === skip) return;
    chance *=
      step.seat === me
        ? stepChance(game.player, street, mine, step)
        : stepChance(game.opponent, street, theirs, step);
  });
  return chance;
}

/**
 * The player's net chips, in flop pots, when `path` folds on a street that began with `pot`:
 * what the player collects less all it put in after the flop. Both players put in the same
 * before the street, (pot − 1) / 2 each.
 */
export function foldValue(game: Game, pot: number, path: StreetPath): number {
  const me = playerSeat(game);
  const before = (pot - 1) / 2;
  if (path.folder === me) return -(before + path.put[me]);
  return pot + path.put[me === 0 ? 1 : 0] - before;
}

/** The player's net chips at the showdown of a final pot `pot`, by result. */
export function showdownValues(pot: number): Float64Array {
  const before = (pot - 1) / 2;
  return Float64Array.of(-before, pot / 2 - before, pot - before);
}

/**
 * Values that depend on what comes after a street: for each pot the street can end with, one
 * number per later cell part (later strengths and the result).
 */
type Tail = (pot: number) => Float64Array;

/**
 * Each cell's value to the player, in flop pots: (chips it collects − chips it puts in after
 * the flop) ÷ the flop pot. The two players' values in a cell always add up to 1.
 */
export function valueTable(game: Game): Float64Array {
  return streetValues(game, 0)(1);
}

/** The values from the start of `street` on, for each pot the street can start with. */
export function streetValues(game: Game, street: number): Tail {
  const tail: Tail =
    street === STREETS.length - 1 ? showdownValues : streetValues(game, street + 1);
  return memo((pot) => playStreet(game, street, pot, tail));
}

/** Values from a street that begins with `pot`, by strength pair then by `tail`'s parts. */
function playStreet(game: Game, street: number, pot: number, tail: Tail): Float64Array {
  const n = STREET_STRENGTHS[street]!;
  const width = cellWidth(street);
  const values = new Float64Array(n * n * width);
  forEachStreetPath(game, street, pot, (path, at, mine, theirs) => {
    const chance = pathChance(game, street, path, mine, theirs);
    if (chance === 0) return;
    if (path.folder !== undefined) {
      const value = chance * foldValue(game, pot, path);
      for (let i = 0; i < width; i++) values[at + i]! += value;
    } else {
      const after = tail(potAfter(pot, path));
      for (let i = 0; i < width; i++) values[at + i]! += chance * after[i]!;
    }
  });
  return values;
}

/** The pot the next street begins with after `path`. */
export const potAfter = (pot: number, path: StreetPath) => pot + path.put[0] + path.put[1];

/**
 * Calls `each` for every strength pair of `street` and every path of a street that begins with
 * `pot`, with where the pair starts among the street's values (`pairOffset`) and both strengths.
 * Both seats put in the same before the street, so each has `game.depth − (pot − 1) / 2` behind.
 */
export function forEachStreetPath(
  game: Game,
  street: number,
  pot: number,
  each: (path: StreetPath, at: number, mine: number, theirs: number) => void,
) {
  const n = STREET_STRENGTHS[street]!;
  const paths = streetPaths(pot, game.depth - (pot - 1) / 2, game.sizes);
  for (let mine = 0; mine < n; mine++) {
    for (let theirs = 0; theirs < n; theirs++) {
      const at = pairOffset(street, mine, theirs);
      for (const path of paths)
        each(path, at, strengthAt(street, mine), strengthAt(street, theirs));
    }
  }
}

/** `compute` remembering each pot's result; pots come from a few exact sums, so keys repeat. */
function memo(compute: Tail): Tail {
  const seen = new Map<number, Float64Array>();
  return (pot) => {
    let values = seen.get(pot);
    if (!values) seen.set(pot, (values = compute(pot)));
    return values;
  };
}
