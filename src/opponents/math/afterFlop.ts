/**
 * What a hand is worth after the flop (part 3 of `docs/plans/opponent-model.md`): the inputs that
 * generate the after-flop tables, and the opponents' three policies. `scripts/after-flop.ts` and
 * `scripts/orders.ts` play the game (`game.ts`) with them; every number below is an input of the
 * tables, so each one is part of their fingerprint.
 */
import { handKey, handOfKey, type Hand } from '../../hands/cards';
import { headsUpShare } from '../../hands/math/headsUp';
import { BET_SIZES } from './game';
import { policyOf, type Habits, type Policy } from './policy';
import { CLASS_CUTS, DRAW_CLASS, DRAW_OUTS } from './strength';

/** Raise this when the generators change what they compute, so stale tables fail their test. */
export const AFTER_FLOP_VERSION = 1;

/**
 * Chips behind at the flop, in flop pots, where the tables store values (part 3, "Stack depth").
 * Depth 0 is all-in, whose value is the all-in win share of `hands/math/headsup.json`, so the
 * tables store only the others.
 */
export const DEPTHS = [1, 2, 4, 8, 16, 32] as const;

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

/**
 * The fixed reference profile the player's policy and the hand orders are trained against
 * (part 3, "Which piece makes which table"): the published 37% played and 6% raised taken as
 * settings, not calibrated. Shares are of all hands, counted in holdings.
 */
export const REFERENCE_PROFILE = {
  /** `plays`: hands put in when nobody raised. */
  plays: 0.37,
  /** `raises`: hands raised when nobody raised. */
  raises: 0.06,
  /** Hands that continue facing a raise, at the default continue rule (part 1). */
  continues: 0.2,
  /** Hands that re-raise: `reraises` 4% of the 20% that continue. */
  reraises: 0.008,
  /** Hands that call a re-raise: the top half of the raising range, below the re-raisers. */
  callsReraise: 0.03,
} as const;

/** A range as a band of the hand order: from the best `from` share to the best `to` share. */
export interface Band {
  readonly from: number;
  readonly to: number;
}

/** The player's and the opponent's ranges on each line, from the reference profile. */
export function referenceRanges(line: Line): { readonly player: Band; readonly opponent: Band } {
  const { plays, raises, continues, reraises, callsReraise } = REFERENCE_PROFILE;
  const limps = { from: raises, to: plays };
  const opens = { from: 0, to: raises };
  const calls = { from: reraises, to: continues };
  const reraise = { from: 0, to: reraises };
  const callsIt = { from: reraises, to: callsReraise };
  switch (line) {
    case 'unraised':
      return { player: limps, opponent: limps };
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
  return policyOf((cls, draws) => rows[`c${cls}${draws ? 'draw' : ''}` as keyof HabitRows]);
}

/**
 * How deals are made (`deals.ts`): `tries` per hand pair for every 4 flops a flop family stands
 * for (families stand for 4, 12 or 24), so 4 tries each pair 22,100 times in all, from seeded
 * streams named by the flop.
 */
export const DEALS = { tries: 4, seed: 20261217 } as const;

/**
 * Every input of the after-flop tables except the hand orders, which `scripts/after-flop.ts`
 * adds: when any changes, the tables' fingerprints stop matching.
 */
export const AFTER_FLOP_INPUTS = {
  version: AFTER_FLOP_VERSION,
  classCuts: CLASS_CUTS,
  drawOuts: DRAW_OUTS,
  drawClass: DRAW_CLASS,
  sizes: BET_SIZES,
  depths: DEPTHS,
  lines: LINES,
  habits: OPPONENT_HABITS,
  reference: REFERENCE_PROFILE,
  orderDepth: ORDER_DEPTH,
  orderLine: ORDER_LINE,
  deals: DEALS,
};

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
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}

/**
 * One hand's after-flop table, as `scripts/after-flop.ts` writes `flop/<hand>.json`: for each
 * hand against it, value per flop pot by line, position, opponent level and depth, laid out in
 * that order with depths fastest.
 */
export interface AfterFlopTable {
  readonly fingerprint: string;
  readonly hand: string;
  readonly against: Readonly<Record<string, readonly number[]>>;
}

/** Where a table's values for one line, position and level start among a hand's numbers. */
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
  const allIn = headsUpShare(handOfKey(table.hand), against);
  const values = table.against[handKey(against)]!;
  const at = tableOffset(key.line, key.position, key.level);
  const grid = [0, ...DEPTHS];
  const value = (i: number) => (i === 0 ? allIn : values[at + i - 1]!);
  if (depth >= grid.at(-1)!) return value(grid.length - 1);
  const upper = grid.findIndex((d) => d > depth);
  const share = (depth - grid[upper - 1]!) / (grid[upper]! - grid[upper - 1]!);
  return value(upper - 1) + share * (value(upper) - value(upper - 1));
}

/**
 * The hand orders (part 1) are found by fixed-point rounds: the reference ranges need an order,
 * and the order comes from values trained on those ranges. The first round's ranges use the
 * all-in share against one random hand; each later round uses the default order the round before
 * it found, until no hand crosses a reference cut or `rounds` runs out.
 */
export const ORDERS_INPUTS = {
  ...AFTER_FLOP_INPUTS,
  orders: { start: 'all-in share against one random hand', rounds: 8 },
};

/** Every input of the per-hand tables: the after-flop inputs and the hand orders they read. */
export const flopTablesInputs = (ordersFingerprint: string) => ({
  ...AFTER_FLOP_INPUTS,
  orders: ordersFingerprint,
});
