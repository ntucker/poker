/**
 * What a call is worth to an opponent (part 2 of `docs/plans/opponent-model.md`): the raiser's
 * presented range, the share per pot a caller's hand takes against it, and EV_call from there.
 *
 * Opponents read every other player as a default player of that seat, so a raise presents the
 * range the default profile raises with from that seat at that size. Those ranges are fixed once
 * the default is, so `scripts/calls.ts` prices every caller hand against each of them ahead of
 * time (`calls.bin`, read as a `CallsTable`).
 */
import { dealsOf, HANDS } from '../hands/cards';
import {
  AFTER_FLOP_LEVELS,
  depthBracket,
  DEPTHS,
  POSITIONS,
  type AfterFlopLevel,
  type Position,
} from './math/afterFlop';
import {
  ALL_HANDS,
  answerChances,
  continueChances,
  MOST_BEHIND,
  openChances,
  type PerHand,
  type Profile,
} from './profile';

/** Open sizes the answer tries (part 2, "The best size"), in blinds; all-in is apart. */
export const OPEN_SIZES = [2.5, 3, 4, 5, 6, 8, 10, 15] as const;
export type OpenSize = (typeof OPEN_SIZES)[number];

/** The stack, in blinds, every seat has when presented ranges are worked out. */
export const PRESENTED_STACK = 100;

/**
 * A seat facing an open, as far as its answer depends on it: the range it acts from (`fresh`
 * when it has not acted, `limped` when it limped), its place after the flop against the raiser,
 * the chips it already has in, and the other chips in the pot besides the raise.
 */
export interface AnsweringSeat {
  readonly range: 'fresh' | 'limped';
  readonly position: Position;
  readonly inPot: number;
  readonly dead: number;
  /** Players behind the raiser when it opened, which sets its open range. */
  readonly raiserBehind: number;
}

/**
 * Every kind of seat that can face an open. A seat that has not acted and is not a blind always
 * sits after the raiser, so it is in position; the blinds are out of position unless the small
 * blind raised the big blind. A limper put in 1; when the big blind raises a limper, only the
 * small blind's half is dead.
 */
export const ANSWERING_SEATS = {
  late: { range: 'fresh', position: 'inPosition', inPot: 0, dead: 1.5, raiserBehind: MOST_BEHIND },
  smallBlind: {
    range: 'fresh',
    position: 'outOfPosition',
    inPot: 0.5,
    dead: 1,
    raiserBehind: MOST_BEHIND,
  },
  bigBlind: {
    range: 'fresh',
    position: 'outOfPosition',
    inPot: 1,
    dead: 0.5,
    raiserBehind: MOST_BEHIND,
  },
  bigBlindAgainstSmallBlind: {
    range: 'fresh',
    position: 'inPosition',
    inPot: 1,
    dead: 0,
    raiserBehind: 1,
  },
  limper: {
    range: 'limped',
    position: 'outOfPosition',
    inPot: 1,
    dead: 1.5,
    raiserBehind: MOST_BEHIND,
  },
  limperAgainstBigBlind: {
    range: 'limped',
    position: 'inPosition',
    inPot: 1,
    dead: 0.5,
    raiserBehind: 0,
  },
} as const satisfies Record<string, AnsweringSeat>;
export type AnsweringSeatName = keyof typeof ANSWERING_SEATS;
const SEAT_NAMES = Object.keys(ANSWERING_SEATS) as AnsweringSeatName[];

/** A range a raise presents: an open from a seat with `behind` players left, or a re-raise. */
export type Presented =
  | { readonly action: 'open'; readonly behind: number }
  | { readonly action: 'reraise'; readonly seat: AnsweringSeatName; readonly facing: OpenSize };

/** Every presented range, in the order `calls.bin` keeps them. */
export const PRESENTED: readonly Presented[] = [
  ...Array.from({ length: MOST_BEHIND + 1 }, (_, behind) => ({ action: 'open' as const, behind })),
  ...SEAT_NAMES.flatMap((seat) =>
    OPEN_SIZES.map((facing) => ({ action: 'reraise' as const, seat, facing })),
  ),
];

const presentedKey = (p: Presented) =>
  p.action === 'open' ? `open/${p.behind}` : `reraise/${p.seat}/${p.facing}`;
const PRESENTED_INDEX = new Map(PRESENTED.map((p, i) => [presentedKey(p), i]));

/** Where `presented` sits in `PRESENTED`. */
export function presentedIndex(presented: Presented): number {
  const index = PRESENTED_INDEX.get(presentedKey(presented));
  if (index === undefined) throw new RangeError(`no presented range ${presentedKey(presented)}`);
  return index;
}

/**
 * How many values a caller hand has against one range: the all-in share, then one per opponent
 * level, position and depth, laid out in that order with depths fastest (as the working table).
 */
export const CALL_VALUES = 1 + AFTER_FLOP_LEVELS.length * POSITIONS.length * DEPTHS.length;

/** Where a value sits among a caller hand's `CALL_VALUES`; depth 0 is the all-in share. */
export function callValueOffset(level: AfterFlopLevel, position: Position, depth: number): number {
  if (depth === 0) return 0;
  const stored = DEPTHS.indexOf(depth as (typeof DEPTHS)[number]);
  if (stored < 0) throw new RangeError(`${depth} is not a stored depth`);
  const game = AFTER_FLOP_LEVELS.indexOf(level) * POSITIONS.length + POSITIONS.indexOf(position);
  return 1 + game * DEPTHS.length + stored;
}

/** Every caller hand's values against one range: `CALL_VALUES` per hand, in `HANDS` order. */
export type RangeValues = Float32Array;

/**
 * Each caller hand's share per flop pot against each presented range. Ranges that came out the
 * same (every open, while `positional` is 0) are stored once: `rangeOf` maps each of `PRESENTED`
 * to its place in `ranges`.
 */
export interface CallsTable {
  readonly fingerprint: string;
  readonly rangeOf: readonly number[];
  readonly ranges: readonly RangeValues[];
}

/**
 * The share per flop pot `hand` (a place in `HANDS`) takes against `presented`, playing at
 * `level` from `position`, with `depth` flop pots behind: read straight between the stored
 * depths, and as the deepest beyond it.
 */
export function shareAgainst(
  table: CallsTable,
  presented: Presented,
  hand: number,
  level: AfterFlopLevel,
  position: Position,
  depth: number,
): number {
  const values = table.ranges[table.rangeOf[presentedIndex(presented)]!]!;
  const at = hand * CALL_VALUES;
  const { lower, upper, share } = depthBracket(depth, [0, ...DEPTHS]);
  const low = values[at + callValueOffset(level, position, lower)]!;
  return low + share * (values[at + callValueOffset(level, position, upper)]! - low);
}

/** A call as its caller sees it, in blinds. */
export interface CallSpot {
  /** The pot before the call, every earlier caller's chips included. */
  readonly pot: number;
  /** What the call adds. */
  readonly owed: number;
  /** Chips the caller has behind after calling, capped by the raiser's. */
  readonly behind: number;
  readonly position: Position;
}

/**
 * EV_call in blinds (part 2): the pot after the call times the caller's share per pot against
 * `presented`, at the depth in pots that pot leaves behind, less what the call adds.
 */
export function callValue(
  table: CallsTable,
  presented: Presented,
  hand: number,
  level: AfterFlopLevel,
  { pot, owed, behind, position }: CallSpot,
): number {
  const after = pot + owed;
  return after * shareAgainst(table, presented, hand, level, position, behind / after) - owed;
}

/** The call a seat of kind `seat` faces when raised to `size` (`PRESENTED_STACK` deep). */
export function answeringSpot(seat: AnsweringSeat, size: number): CallSpot {
  return {
    pot: seat.dead + size + seat.inPot,
    owed: size - seat.inPot,
    behind: PRESENTED_STACK - size,
    position: seat.position,
  };
}

/**
 * The range a seat of kind `seat` re-raises an open to `size` with, as a weight per hand (the
 * form `pairWeight` reads), with `opens` the calls table that prices the open it faces.
 */
export function reraiseRange(
  profile: Profile,
  opens: CallsTable,
  seat: AnsweringSeat,
  size: number,
): PerHand {
  const from = seat.range === 'fresh' ? ALL_HANDS : openChances(profile, MOST_BEHIND).call;
  const open: Presented = { action: 'open', behind: seat.raiserBehind };
  const spot = answeringSpot(seat, size);
  const continues = continueChances(profile, (h) =>
    callValue(opens, open, h, profile.afterFlop, spot),
  );
  const { raise } = answerChances(profile, continues, from);
  return weighted(raise, from);
}

/** Chances over a range as a weight per hand, in holdings. */
const weighted = (chances: PerHand, range: PerHand = ALL_HANDS): PerHand =>
  chances.map((c, h) => c * range[h]! * dealsOf(HANDS[h]!));

/**
 * The calls table of `profile`'s presented ranges, with `price` giving every caller hand's
 * values against a range (a weight per hand). The opens come first, because a re-raise range
 * depends on what calling the open is worth.
 */
export function callsTableOf(
  profile: Profile,
  price: (range: PerHand) => RangeValues,
  fingerprint: string,
): CallsTable {
  const ranges: PerHand[] = [];
  const values: RangeValues[] = [];
  const rangeOf: number[] = [];
  const add = (range: PerHand) => {
    let at = ranges.findIndex((r) => r.every((w, h) => w === range[h]));
    if (at < 0) {
      at = ranges.push(range) - 1;
      values.push(price(range));
    }
    rangeOf.push(at);
  };
  for (const p of PRESENTED) {
    if (p.action === 'open') add(weighted(openChances(profile, p.behind).raise));
  }
  const opens: CallsTable = { fingerprint, rangeOf: [...rangeOf], ranges: values };
  for (const p of PRESENTED) {
    if (p.action === 'reraise') {
      add(reraiseRange(profile, opens, ANSWERING_SEATS[p.seat], p.facing));
    }
  }
  return { fingerprint, rangeOf, ranges: values };
}
