/**
 * What a hand is worth after the flop (part 3 of `docs/plans/opponent-model.md`): the inputs that
 * generate the after-flop tables, and the opponents' three policies. `scripts/after-flop.ts` and
 * `scripts/orders.ts` play the game (`game.ts`) with them; every number below is an input of the
 * tables, so each one is part of their fingerprint.
 */
import { handIndex, handKey, handOfKey, HANDS, type Hand } from '../../hands/cards';
import { pairWeight, type Band } from '../range';
import { headsUpShare } from '../../hands/math/headsUp';
import winShare from '../../hands/math/win-share.json';
import { BET_SIZES } from './game';
import { policyOf, type Habits, type Policy } from './policy';
import { CLASS_CUTS, DRAW_CLASS, DRAW_OUTS, strengthName } from './strength';

/** Raise this when the generators change what they compute, so stale tables fail their test. */
export const AFTER_FLOP_VERSION = 6;

/**
 * Chips behind at the flop, in flop pots, where the tables store values (part 3, "Stack depth").
 * Depth 0 is all-in, whose value is the all-in win share of `hands/math/headsup.json`, so the
 * tables store only the others.
 */
export const DEPTHS = [1, 2, 4, 8, 16, 32] as const;
export type Depth = (typeof DEPTHS)[number];

/** The player's seat after the flop: out of position acts first on every street. */
export const POSITIONS = ['inPosition', 'outOfPosition'] as const;
export type Position = (typeof POSITIONS)[number];

/**
 * The five pre-flop lines (part 3): the player's after-flop policy is trained for each, against
 * the ranges that line leaves, so one hand can be worth different amounts on different lines.
 * A pot with more raises maps to the last two by who made the last raise.
 */
export const LINES = [
  'unraised',
  'raisedAndCalled',
  'calledRaise',
  'reraised',
  'calledReraise',
] as const;
export type Line = (typeof LINES)[number];

/** An opponent's `afterFlop` setting (part 1). */
export const AFTER_FLOP_LEVELS = ['foldsALot', 'default', 'paysOff'] as const;
export type AfterFlopLevel = (typeof AFTER_FLOP_LEVELS)[number];

/** The shares of all hands, counted in holdings, that make the ranges of each line. */
export interface ReferenceProfile {
  readonly plays: number;
  readonly raises: number;
  /**
   * The band a seat that had not acted calls an open with (re-raises taken out): the points of
   * the order holding 10% and 90% of those calls' weight, like `othersCallFrom`.
   */
  readonly callsFrom: number;
  readonly callsTo: number;
  readonly reraises: number;
  readonly callsReraise: number;
  /**
   * The band a seat other than the opener calls a re-raise with: below the re-raises when it
   * called the open first, or any strong hand when it had not acted yet (there are no 4-bets).
   */
  readonly othersCallFrom: number;
  readonly othersCallTo: number;
}

/**
 * Piece B's training ranges: the published 37% played and 6% raised taken as settings. The
 * shipped data trains on the calibrated default's instead (`calibration.json`, `training`); this
 * stays as the reference that tests and reports compare against.
 */
export const REFERENCE_PROFILE: ReferenceProfile = {
  /** `plays`: hands put in when nobody raised. */
  plays: 0.37,
  /** `raises`: hands raised when nobody raised. */
  raises: 0.06,
  /** Hands that continue facing a raise, at the default continue rule (part 1). */
  /** Piece B cut callers of an open below the re-raises, at the share that continues. */
  callsFrom: 0.008,
  callsTo: 0.2,
  /** Hands that re-raise: `reraises` 4% of the 20% that continue. */
  reraises: 0.008,
  /** Hands an opener calls a re-raise with: the top of its raising range (no 4-bets). */
  callsReraise: 0.03,
  /** Piece B gave every caller of a re-raise one band: below the re-raises, to `callsReraise`. */
  othersCallFrom: 0.008,
  othersCallTo: 0.03,
};

/** A profile's shares as cuts of a hand order: every range edge it makes. */
export const cutsOf = (profile: ReferenceProfile): number[] => Object.values(profile);

/**
 * The player's and the opponent's ranges on each line, from `profile`, with the player in
 * `position`. When nobody raised, a heads-up flop always has the big blind in it, and the big
 * blind's free check is not a voluntary play (part 1): it holds every hand it did not raise. It
 * is out of position against a limper; a completed small blind against it is the rarer case and
 * plays as that one.
 */
export function referenceRanges(
  line: Line,
  profile: ReferenceProfile,
  position: Position,
): { readonly player: Band; readonly opponent: Band } {
  const { plays, raises, callsFrom, callsTo, reraises, callsReraise } = profile;
  const limps = { from: raises, to: plays };
  const opens = { from: 0, to: raises };
  const calls = { from: callsFrom, to: callsTo };
  const reraise = { from: 0, to: reraises };
  // Another seat re-raised, so the opener's calling range keeps its top hands: with no 4-bets
  // in the model, an opener calls a re-raise with AA too.
  const callsIt = { from: 0, to: callsReraise };
  const checks = { from: raises, to: 1 };
  switch (line) {
    case 'unraised':
      return position === 'outOfPosition'
        ? { player: checks, opponent: limps }
        : { player: limps, opponent: checks };
    case 'raisedAndCalled':
      return { player: opens, opponent: calls };
    case 'calledRaise':
      return { player: calls, opponent: opens };
    case 'reraised':
      return { player: reraise, opponent: callsIt };
    case 'calledReraise':
      return { player: callsIt, opponent: reraise };
  }
}

/** The player's place in the acting order after the flop, with two or more opponents. */
export const PLACES = ['first', 'middle', 'last'] as const;
export type Place = (typeof PLACES)[number];

/** How many opponents act before the player in `place`, with `opponents` of them. */
export function opponentsBefore(place: Place, opponents: number): number {
  if (place === 'first') return 0;
  return place === 'last' ? opponents : Math.floor(opponents / 2);
}

/** Who holds what in a multiway spot: the player's band and each opponent's, in acting order. */
export interface Seating {
  /** How often the line is played with this seating. */
  readonly share: number;
  readonly player: Band;
  readonly opponents: readonly Band[];
}

/**
 * The seatings of `line` with `opponents` opponents, as `referenceRanges` gives them heads-up.
 * When nobody raised, the seat acting first after the flop is the big blind, holding every hand
 * it did not raise, and the rest limped. When the player called a raise, the raiser is the
 * opponent acting last and the other opponents called it, as the player did.
 *
 * After a re-raise, one seat is the opener, holding the top of its raising range (no 4-bets), and
 * the rest called the re-raise without opening (`othersCallFrom` to `othersCallTo`). The line does
 * not say where the opener sits after the flop, so each seat that could have opened is the opener
 * as often: every opponent when the player re-raised; when the player called the re-raise, the
 * re-raiser acts last and each caller, the player included, is the opener as often.
 */
export function multiwaySeatings(
  line: Line,
  profile: ReferenceProfile,
  place: Place,
  opponents: number,
): readonly Seating[] {
  const callers = referenceRanges(line, profile, 'outOfPosition');
  const others = { from: profile.othersCallFrom, to: profile.othersCallTo };
  const only = (player: Band, seats: readonly Band[]) => [{ share: 1, player, opponents: seats }];
  /** For each of `slots` seats, the seats with that one holding `opener` and the rest `others`. */
  const openerIn = (slots: number, opener: Band) =>
    Array.from({ length: slots }, (_, slot) =>
      Array.from({ length: slots }, (_, i) => (i === slot ? opener : others)),
    );
  switch (line) {
    case 'unraised': {
      const { player: checks, opponent: limps } = callers;
      if (place === 'first') return only(checks, Array(opponents).fill(limps));
      return only(limps, [checks, ...Array(opponents - 1).fill(limps)]);
    }
    case 'raisedAndCalled':
      return only(callers.player, Array(opponents).fill(callers.opponent));
    case 'calledRaise':
      return only(callers.player, [...Array(opponents - 1).fill(callers.player), callers.opponent]);
    case 'reraised':
      return openerIn(opponents, callers.opponent).map((seats) => ({
        share: 1 / opponents,
        player: callers.player,
        opponents: seats,
      }));
    case 'calledReraise': {
      const { player: opener, opponent: reraiser } = callers;
      return [
        {
          share: 1 / opponents,
          player: opener,
          opponents: [...Array(opponents - 1).fill(others), reraiser],
        },
        ...openerIn(opponents - 1, opener).map((seats) => ({
          share: 1 / opponents,
          player: others,
          opponents: [...seats, reraiser],
        })),
      ];
    }
  }
}

/**
 * The hand order is part 3's value against a random hand at a 100-blind stack behind a 6-blind
 * pot, in flop pots, on the line where nobody raised (the ranges carry no information).
 */
export const ORDER_DEPTH = 100 / 6;
export const ORDER_LINE: Line = 'unraised';

/**
 * Opponents' habits by strength (part 3; assumptions the owner reviews). Rows are the four
 * classes, best first, then the two that can draw. Each row lists, by situation, the chances of
 * [check, bet] first to act and facing a check, [fold, call, raise] facing a bet and
 * [fold, call] facing a raise. The river uses the class rows: a missed draw plays as its class.
 */
type HabitRows = Readonly<Record<'c0' | 'c1' | 'c2' | 'c3' | 'c2draw' | 'c3draw', Habits>>;

/** Betting when nobody has bet yet, shared by the three levels: they differ in what they call. */
const BETS = {
  c0: { first: [0.45, 0.55], facingCheck: [0.25, 0.75] },
  c1: { first: [0.45, 0.55], facingCheck: [0.3, 0.7] },
  c2: { first: [0.75, 0.25], facingCheck: [0.65, 0.35] },
  c3: { first: [0.9, 0.1], facingCheck: [0.8, 0.2] },
  c2draw: { first: [0.65, 0.35], facingCheck: [0.55, 0.45] },
  c3draw: { first: [0.7, 0.3], facingCheck: [0.6, 0.4] },
} as const;

const DEFAULT_HABITS: HabitRows = {
  c0: { ...BETS.c0, facingBet: [0, 0.5, 0.5], facingRaise: [0, 1] },
  c1: { ...BETS.c1, facingBet: [0.05, 0.8, 0.15], facingRaise: [0.3, 0.7] },
  c2: { ...BETS.c2, facingBet: [0.45, 0.55, 0], facingRaise: [0.75, 0.25] },
  c3: { ...BETS.c3, facingBet: [0.9, 0.1, 0], facingRaise: [0.97, 0.03] },
  c2draw: { ...BETS.c2draw, facingBet: [0.15, 0.8, 0.05], facingRaise: [0.5, 0.5] },
  c3draw: { ...BETS.c3draw, facingBet: [0.35, 0.6, 0.05], facingRaise: [0.7, 0.3] },
};

const FOLDS_A_LOT_HABITS: HabitRows = {
  c0: DEFAULT_HABITS.c0,
  c1: { ...BETS.c1, facingBet: [0.15, 0.7, 0.15], facingRaise: [0.5, 0.5] },
  c2: { ...BETS.c2, facingBet: [0.7, 0.3, 0], facingRaise: [0.9, 0.1] },
  c3: { ...BETS.c3, facingBet: [0.97, 0.03, 0], facingRaise: [1, 0] },
  c2draw: { ...BETS.c2draw, facingBet: [0.4, 0.55, 0.05], facingRaise: [0.75, 0.25] },
  c3draw: { ...BETS.c3draw, facingBet: [0.6, 0.37, 0.03], facingRaise: [0.9, 0.1] },
};

/** "Pays off a lot" calls more bets with the top 20% and the middle 30% (part 3). */
const PAYS_OFF_HABITS: HabitRows = {
  c0: DEFAULT_HABITS.c0,
  c1: { ...BETS.c1, facingBet: [0, 0.85, 0.15], facingRaise: [0.05, 0.95] },
  c2: { ...BETS.c2, facingBet: [0.15, 0.85, 0], facingRaise: [0.4, 0.6] },
  c3: { ...BETS.c3, facingBet: [0.7, 0.3, 0], facingRaise: [0.9, 0.1] },
  c2draw: { ...BETS.c2draw, facingBet: [0.05, 0.9, 0.05], facingRaise: [0.25, 0.75] },
  c3draw: { ...BETS.c3draw, facingBet: [0.2, 0.75, 0.05], facingRaise: [0.5, 0.5] },
};

export const OPPONENT_HABITS: Readonly<Record<AfterFlopLevel, HabitRows>> = {
  foldsALot: FOLDS_A_LOT_HABITS,
  default: DEFAULT_HABITS,
  paysOff: PAYS_OFF_HABITS,
};

/** The policy an opponent at `level` plays. */
export function opponentPolicy(level: AfterFlopLevel): Policy {
  const rows = OPPONENT_HABITS[level];
  return policyOf((cls, draws) => rows[strengthName(cls, draws) as keyof HabitRows]);
}

/**
 * How deals are made (`deals.ts`): `tries` per hand pair for every 4 flops a flop family stands
 * for (families stand for 4, 12 or 24), so one try per flop and 22,100 tries per pair in all,
 * from seeded streams named by the flop. The cache keeps them in `shards` files of about 160 MB,
 * however many cores deal them.
 */
export const DEALS = { tries: 4, seed: 20261217, shards: 16 } as const;

/**
 * What the dealt cells depend on: the deals cache is keyed by its fingerprint. Every generated
 * file indexes hands by their place in `HANDS`, so that order is an input too.
 */
export const DEAL_INPUTS = {
  version: AFTER_FLOP_VERSION,
  hands: HANDS.map(handKey),
  classCuts: CLASS_CUTS,
  drawOuts: DRAW_OUTS,
  drawClass: DRAW_CLASS,
  deals: DEALS,
};

/**
 * What a game's values depend on besides the trained policy, and how tables lay them out
 * (`tableOffset`): the working table's fingerprint, and part of every other.
 */
export const GAME_INPUTS = {
  ...DEAL_INPUTS,
  sizes: BET_SIZES,
  habits: OPPONENT_HABITS,
  layout: { lines: LINES, positions: POSITIONS, levels: AFTER_FLOP_LEVELS, depths: DEPTHS },
};

/** How many hex digits a fingerprint has. */
export const FINGERPRINT_LENGTH = 14;

/**
 * A short fingerprint of `inputs` (cyrb53 of their JSON): equal inputs give equal fingerprints,
 * and any change almost surely gives another.
 */
export function fingerprint(inputs: unknown): string {
  const text = JSON.stringify(inputs);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(FINGERPRINT_LENGTH, '0');
}

/** How many values a hand's table holds against each hand: one per line, position, level and depth. */
export const TABLE_GAMES =
  LINES.length * POSITIONS.length * AFTER_FLOP_LEVELS.length * DEPTHS.length;

/**
 * One hand's after-flop table, as `scripts/after-flop.ts` writes `flop/<hand>.bin` (`tableFile.ts`):
 * for each hand against it in `HANDS` order, value per flop pot by line, position, opponent level
 * and depth, laid out in that order with depths fastest.
 */
export interface AfterFlopTable {
  readonly fingerprint: string;
  readonly hand: string;
  /** Value per flop pot, `TABLE_GAMES` per hand against it; 32 bits hold the file's precision. */
  readonly values: Float32Array;
  /** Value per flop pot against several opponents, laid out as `multiwayTable.ts` says. */
  readonly multiway: Float32Array;
}

/**
 * Where a table's values for one line, position and level start among a hand's numbers. The
 * layout is `GAME_INPUTS.layout`, so changing it changes the fingerprints.
 */
export function tableOffset(line: Line, position: Position, level: AfterFlopLevel): number {
  const index =
    (LINES.indexOf(line) * POSITIONS.length + POSITIONS.indexOf(position)) *
      AFTER_FLOP_LEVELS.length +
    AFTER_FLOP_LEVELS.indexOf(level);
  return index * DEPTHS.length;
}

/** What a value is read for: the pre-flop line, the player's position and the opponent level. */
export interface TableKey {
  readonly line: Line;
  readonly position: Position;
  readonly level: AfterFlopLevel;
}

/**
 * The depths on either side of `depth` in `grid` (ascending), and how far between them it sits;
 * beyond the deepest, the deepest on both sides. Below the shallowest, `depth` has no bracket.
 */
export function depthBracket(
  depth: number,
  grid: readonly number[],
): { lower: number; upper: number; share: number } {
  if (depth < grid[0]!) throw new RangeError(`${depth} is shallower than ${grid[0]}`);
  const deepest = grid.at(-1)!;
  if (depth >= deepest) return { lower: deepest, upper: deepest, share: 0 };
  const upper = grid.findIndex((d) => d > depth);
  const [low, high] = [grid[upper - 1]!, grid[upper]!];
  return { lower: low, upper: high, share: (depth - low) / (high - low) };
}

/**
 * The value per flop pot of `table`'s hand against `against`, with `depth` flop pots behind:
 * read straight between the stored depths, from the all-in share (`headsup.json`) at depth 0,
 * and as the deepest stored depth beyond it.
 */
export function valueAt(
  table: AfterFlopTable,
  against: Hand,
  key: TableKey,
  depth: number,
): number {
  const at = handIndex(against) * TABLE_GAMES + tableOffset(key.line, key.position, key.level);
  return betweenDepths(
    depth,
    () => headsUpShare(handOfKey(table.hand), against),
    (depthIndex) => table.values[at + depthIndex]!,
  );
}

/**
 * A value at `depth` read straight between the stored depths: `allIn` at depth 0, `stored(i)` at
 * `DEPTHS[i]`, and the deepest stored value for any depth past the deepest.
 */
export function betweenDepths(
  depth: number,
  allIn: () => number,
  stored: (depthIndex: number) => number,
): number {
  const valueAtDepth = (d: number) => {
    if (d === 0) return allIn();
    const index = DEPTHS.indexOf(d as Depth);
    if (index < 0) throw new RangeError(`${d} is not a stored depth`);
    return stored(index);
  };
  const { lower, upper, share } = depthBracket(depth, [0, ...DEPTHS]);
  const low = valueAtDepth(lower);
  return low + share * (valueAtDepth(upper) - low);
}

/**
 * The value per flop pot of `table`'s hand against `range` (a weight per hand, as `handWeights`
 * gives), with `depth` flop pots behind: `valueAt` against each hand, weighted by `pairWeight`.
 */
export function valueAgainstRange(
  table: AfterFlopTable,
  range: Float64Array,
  key: TableKey,
  depth: number,
): number {
  const mine = handIndex(handOfKey(table.hand));
  let total = 0;
  let weight = 0;
  HANDS.forEach((against, theirs) => {
    const w = pairWeight(range, mine, theirs);
    if (w === 0) return;
    total += w * valueAt(table, against, key, depth);
    weight += w;
  });
  return total / weight;
}

/**
 * The working table (part 3, "Which piece makes which table"): each hand against each hand with
 * both sides on opponent policies, the caller (first hand) on each level and the raiser on the
 * default, by depth and position. Piece C prices calls with it. It depends on no profile and is
 * not shipped (`scripts/afterFlopModel.ts` keeps it in a cache).
 */
export interface WorkingTable {
  readonly fingerprint: string;
  /** Laid out as `games`: level, then position, then depth fastest. */
  readonly games: readonly { level: AfterFlopLevel; position: Position; depth: Depth }[];
  /** For each caller hand key, then raiser hand key: one value per game. */
  readonly values: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>>;
}

/** Always check, call and never raise: when both players play it, every deal goes to showdown. */
export const CHECK_AND_CALL = {
  first: [1, 0],
  facingCheck: [1, 0],
  facingBet: [0, 1, 0],
  facingRaise: [0, 1],
} as const;

/**
 * The policies the player's best response starts from. Improving one key at a time stops at a
 * policy no single key can improve, which need not be the best policy, so training starts from
 * each of these and keeps the one worth most on its own training deals.
 */
export const TRAINING_STARTS = {
  defaultOpponent: OPPONENT_HABITS.default,
  checksAndCalls: CHECK_AND_CALL,
  betsAndRaises: { first: [0, 1], facingCheck: [0, 1], facingBet: [0, 0, 1], facingRaise: [0, 1] },
  even: {
    first: [0.5, 0.5],
    facingCheck: [0.5, 0.5],
    facingBet: [1 / 3, 1 / 3, 1 / 3],
    facingRaise: [0.5, 0.5],
  },
} as const;

/** The policy a training start names. */
export function startPolicy(name: keyof typeof TRAINING_STARTS): Policy {
  if (name === 'defaultOpponent') return opponentPolicy('default');
  const habits = TRAINING_STARTS[name] as Habits;
  return policyOf(() => habits);
}

/**
 * Every input of the hand orders (part 1), trained on the ranges of `profile`: the calibrated
 * default's, so the orders and the calibration are solved together (`scripts/opponents.ts`). Evaluating a hand against a random hand picks no range from an
 * order, but training the player's policy does, so the orders are a fixed point found in
 * rounds: the first round's ranges come from the all-in share against one random hand
 * (win-share.json, fingerprinted under `firstRanges`); each later round uses the default order
 * the round before it found, until no hand crosses a cut of `profile` or `rounds` runs out.
 */
export const ordersInputs = (profile: ReferenceProfile) => ({
  ...GAME_INPUTS,
  reference: profile,
  starts: TRAINING_STARTS,
  orderDepth: ORDER_DEPTH,
  orderLine: ORDER_LINE,
  orders: { firstRanges: fingerprint(winShare.hands), rounds: 8 },
});
