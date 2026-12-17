/**
 * The heads-up after-flop game of part 3 of `docs/plans/opponent-model.md`, played exactly over
 * every action both policies can take. Chips are counted in pots at the flop: the flop pot is 1.
 *
 * A deal reaches the game only as a **cell**: each player's strength on the flop and turn, class
 * on the river, and who wins the showdown. Policies see nothing else, so a deal's value is the
 * value of its cell, and `valueTable` works out every cell's value once.
 */
import { policyIndex, STREETS, type Policy } from './policy';
import { CLASSES, STRENGTHS, strengthOf } from './strength';

/** Bet and raise sizes: a bet is a share of the pot; a raise is to that many times the bet. */
export interface BetSizes {
  readonly bet: number;
  readonly raiseTimes: number;
}
/** Part 3's sizes: bets of 2/3 of the pot, raises to 3 times the bet. */
export const BET_SIZES: BetSizes = { bet: 2 / 3, raiseTimes: 3 };

/** Showdown results from the player's side: 0 loses, 1 splits, 2 wins. */
export const RESULTS = 3;
/** Strengths per player on each street: the river has classes only. */
export const STREET_STRENGTHS = [STRENGTHS, STRENGTHS, CLASSES] as const;
/** The strength of a street's strength index: on the river the index is the class. */
export const strengthAt = (street: number, index: number) =>
  street === 2 ? strengthOf(index, false) : index;

/**
 * The number of cells: both players' flop and turn strengths, river classes, and the result.
 * A cell is laid out flop pair, turn pair, river pair, result, the player's first in each pair.
 */
export const CELLS = cellWidth(-1);

/** How many cell parts follow `street`: later strength pairs times the results. */
export function cellWidth(street: number): number {
  let width = RESULTS;
  for (let later = street + 1; later < STREETS.length; later++)
    width *= STREET_STRENGTHS[later]! ** 2;
  return width;
}

/** The cell of one deal. */
export function cellOf(
  player: readonly [number, number, number],
  opponent: readonly [number, number, number],
  result: number,
): number {
  let cell = 0;
  for (let street = 0; street < STREETS.length; street++) {
    const n = STREET_STRENGTHS[street]!;
    cell = (cell * n + player[street]!) * n + opponent[street]!;
  }
  return cell * RESULTS + result;
}

/** The parts of a cell: each player's strengths by street (class on the river) and the result. */
export function cellParts(cell: number): {
  player: [number, number, number];
  opponent: [number, number, number];
  result: number;
} {
  const result = cell % RESULTS;
  let rest = (cell - result) / RESULTS;
  const player: number[] = [];
  const opponent: number[] = [];
  for (let street = STREETS.length - 1; street >= 0; street--) {
    const n = STREET_STRENGTHS[street]!;
    opponent.unshift(rest % n);
    rest = Math.floor(rest / n);
    player.unshift(rest % n);
    rest = Math.floor(rest / n);
  }
  return {
    player: player as [number, number, number],
    opponent: opponent as [number, number, number],
    result,
  };
}

/** Seat 0 acts first on every street (out of position); seat 1 acts last. */
export type Seat = 0 | 1;

/** One step of a street: a seat acting in a situation, with the actions this step stands for. */
export interface Step {
  readonly seat: Seat;
  readonly situation: number;
  /**
   * The policy's action indices this step takes: usually one, but a call where no raise is
   * possible also takes the raise's chance.
   */
  readonly actions: readonly number[];
  /**
   * Facing a bet or raise: its price (the call over the pot after the call) as a share of the
   * price at the full sizes. Below 1 only when a bet or raise was capped by the stack.
   */
  readonly price: number;
}

/** One way a street can be played out, and the chips each seat put in on it. */
export interface StreetPath {
  readonly steps: readonly Step[];
  /** The seat that folded, or undefined when both go on to the next street or the showdown. */
  readonly folder: Seat | undefined;
  readonly put: readonly [number, number];
}

const FIRST = 0;
const FACING_CHECK = 1;
const FACING_BET = 2;
const FACING_RAISE = 3;
const [CHECK, BET] = [0, 1];
const [FOLD, CALL, RAISE] = [0, 1, 2];

/**
 * Every way a street can go from a pot of `pot` with `stack` behind each seat. Bets and raises
 * are capped at the stack; a seat facing an all-in bet may only fold or call. With nothing
 * behind, nobody acts.
 */
export function streetPaths(pot: number, stack: number, sizes: BetSizes): StreetPath[] {
  if (stack <= 0) return [{ steps: [], folder: undefined, put: [0, 0] }];
  const bet = Math.min(sizes.bet * pot, stack);
  const raise = Math.min(sizes.raiseTimes * bet, stack);
  const canRaise = raise > bet;
  const { bet: share, raiseTimes: times } = sizes;
  const prices = [
    1,
    1,
    bet / (pot + 2 * bet) / (share / (1 + 2 * share)),
    (raise - bet) / (pot + 2 * raise) / (((times - 1) * share) / (1 + 2 * times * share)),
  ];
  const step = (seat: Seat, situation: number, ...actions: number[]): Step => ({
    seat,
    situation,
    actions,
    price: Math.min(1, prices[situation]!),
  });
  /** What follows `bettor` betting after `before`: the other seat answers. */
  const answers = (before: Step[], bettor: Seat): StreetPath[] => {
    const caller: Seat = bettor === 0 ? 1 : 0;
    const put = (bettorPut: number, callerPut: number): [number, number] =>
      bettor === 0 ? [bettorPut, callerPut] : [callerPut, bettorPut];
    const paths: StreetPath[] = [
      { steps: [...before, step(caller, FACING_BET, FOLD)], folder: caller, put: put(bet, 0) },
      {
        steps: [...before, step(caller, FACING_BET, ...(canRaise ? [CALL] : [CALL, RAISE]))],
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
  readonly player: Policy;
  readonly opponent: Policy;
  /** Whether the player acts first on every street (out of position). */
  readonly playerFirst: boolean;
  /** Chips behind each player at the flop, in flop pots. */
  readonly depth: number;
  readonly sizes: BetSizes;
  /**
   * Whether the player's policy is a habit table, as every opponent's is (see `stepChance`),
   * rather than the trained best response, whose choices already weigh each price.
   */
  readonly playerHabits?: boolean;
}

/** The seat the player sits in. */
export const playerSeat = (game: Game): Seat => (game.playerFirst ? 0 : 1);

/**
 * The chance `step` happens on `street` for a seat of that strength playing `policy`. A habit
 * table's fold chances are for bets and raises at the full sizes; facing a cheaper one, capped by
 * the stack, it folds only `step.price` of that chance and calls the rest, so no player folds
 * as often to a tiny all-in as to a full raise.
 */
export function stepChance(
  policy: Policy,
  street: number,
  strength: number,
  step: Step,
  habits: boolean,
): number {
  const at = policyIndex(street, strength, step.situation);
  let chance = 0;
  for (const action of step.actions) chance += policy[at + action]!;
  if (!habits || step.price === 1 || step.situation < FACING_BET) return chance;
  const folds = policy[at + FOLD]!;
  if (step.actions[0] === FOLD) return folds * step.price;
  return step.actions[0] === CALL ? chance + folds * (1 - step.price) : chance;
}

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
        ? stepChance(game.player, street, mine, step, game.playerHabits ?? false)
        : stepChance(game.opponent, street, theirs, step, true);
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
  const stack = game.depth - (pot - 1) / 2;
  const paths = streetPaths(pot, stack, game.sizes);
  const width = cellWidth(street);
  const values = new Float64Array(n * n * width);
  for (let mine = 0; mine < n; mine++) {
    for (let theirs = 0; theirs < n; theirs++) {
      const at = (mine * n + theirs) * width;
      for (const path of paths) {
        const chance = pathChance(
          game,
          street,
          path,
          strengthAt(street, mine),
          strengthAt(street, theirs),
        );
        if (chance === 0) continue;
        if (path.folder !== undefined) {
          const value = chance * foldValue(game, pot, path);
          for (let i = 0; i < width; i++) values[at + i]! += value;
        } else {
          const after = tail(pot + path.put[0] + path.put[1]);
          for (let i = 0; i < width; i++) values[at + i]! += chance * after[i]!;
        }
      }
    }
  }
  return values;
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
