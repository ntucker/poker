/**
 * What a call is worth to an opponent (part 2 of `docs/plans/opponent-model.md`): the raiser's
 * presented range, the share per pot a caller's hand takes against it, and EV_call from there.
 *
 * Opponents read every other player as a default player of that seat, so a raise presents the
 * range the default profile raises with from that seat at that size. Those ranges are fixed once
 * the default is, so `scripts/calls.ts` prices every caller hand against each of them ahead of
 * time (`calls.bin`, read as a `CallsTable`).
 */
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
  type Chances,
  continueChances,
  MOST_BEHIND,
  openChances,
  weighted,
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
 * blind raised the big blind with others folded (heads-up the small blind is the button, so the
 * big blind stays out of position). A limper put in 1 and is out of position against a later seat;
 * against a raise from the blinds it is in position, read as a raise from the big blind, with
 * only the small blind's half dead.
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
  limperInPosition: {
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

const DEPTH_GRID = [0, ...DEPTHS];

/**
 * Every caller hand's share per flop pot against `presented`, playing at `level` from
 * `position`, with `depth` flop pots behind, as a function of the hand (a place in `HANDS`):
 * read straight between the stored depths, and as the deepest beyond it.
 */
export function sharesAgainst(
  table: CallsTable,
  presented: Presented,
  level: AfterFlopLevel,
  position: Position,
  depth: number,
): (hand: number) => number {
  const values = table.ranges[table.rangeOf[presentedIndex(presented)]!]!;
  const { lower, upper, share } = depthBracket(depth, DEPTH_GRID);
  const low = callValueOffset(level, position, lower);
  const high = callValueOffset(level, position, upper);
  return (hand) => {
    const at = hand * CALL_VALUES;
    return values[at + low]! + share * (values[at + high]! - values[at + low]!);
  };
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
 * EV_call in blinds (part 2), as a function of the caller's hand: the pot after the call times
 * the hand's share per pot against `presented`, at the depth in pots that pot leaves behind,
 * less what the call adds.
 */
export function callValues(
  table: CallsTable,
  presented: Presented,
  level: AfterFlopLevel,
  { pot, owed, behind, position }: CallSpot,
): (hand: number) => number {
  const after = pot + owed;
  const shares = sharesAgainst(table, presented, level, position, behind / after);
  return (hand) => after * shares(hand) - owed;
}

/**
 * The call a seat with `inPot` already in faces when raised to `size`, in a pot of `pot`, with
 * every stack `PRESENTED_STACK`.
 */
export const spotAt = (pot: number, inPot: number, size: number, position: Position): CallSpot => ({
  pot,
  owed: size - inPot,
  behind: PRESENTED_STACK - size,
  position,
});

/** The call a seat of kind `seat` faces when raised to `size`. */
export const answeringSpot = (seat: AnsweringSeat, size: number): CallSpot =>
  spotAt(seat.dead + size + seat.inPot, seat.inPot, size, seat.position);

/** Each hand's chance of continuing (part 2) against `presented` in `spot`. */
export const continuesAgainst = (
  profile: Profile,
  table: CallsTable,
  presented: Presented,
  spot: CallSpot,
): PerHand => continueChances(profile, callValues(table, presented, profile.afterFlop, spot));

/**
 * How a seat acting from `from` (all hands, or what it limped with) answers `presented` in
 * `spot`: the chance each hand re-raises, and calls. When the betting rules leave it no raise
 * (`canRaise` false: calling puts it all-in, or nobody left could call more) every continuing
 * hand calls. That is not `spot.behind`, which is capped by the raiser's stack for pricing: a
 * raiser who is all-in for 5 can still be re-raised by a seat that has deeper players behind it.
 */
export function answerTo(
  profile: Profile,
  table: CallsTable,
  presented: Presented,
  spot: CallSpot,
  from: PerHand,
  canRaise: boolean,
): Chances {
  const continues = continuesAgainst(profile, table, presented, spot);
  if (!canRaise) {
    return {
      raise: new Float64Array(continues.length),
      call: continues,
      fold: continues.map((c) => 1 - c),
    };
  }
  return answerChances(profile, continues, from);
}

/** The range a seat that limped with `behind` players left acts from when it faces a raise. */
export const limpedRange = (profile: Profile, behind: number): PerHand =>
  openChances(profile, behind).call;

/**
 * Whether `seat` acts after `other` on every street after the flop, at a table of `players`
 * (seats in pre-flop acting order, the blinds last): after the flop the blinds act first.
 */
export function positionAgainst(seat: number, other: number, players: number): Position {
  // Heads-up the small blind is the button: first before the flop, last after it.
  if (players === 2) return seat === 0 ? 'inPosition' : 'outOfPosition';
  const flopRank = (s: number) => (s >= players - 2 ? s - (players - 2) : s + 2);
  return flopRank(seat) > flopRank(other) ? 'inPosition' : 'outOfPosition';
}

/**
 * Which kind of answering seat a seat at a table of `players` is (seats in pre-flop acting
 * order, the blinds last), facing an open from `opener`: `fresh` when it has not acted.
 */
export function answeringSeatOf(
  seat: number,
  opener: number,
  players: number,
  fresh: boolean,
  position: Position,
): AnsweringSeatName {
  if (!fresh) return position === 'inPosition' ? 'limperInPosition' : 'limper';
  if (seat === players - 2) return 'smallBlind';
  if (seat === players - 1) {
    // Heads-up the big blind is out of position; it reads as `bigBlind`, whose half blind of
    // dead money is the only difference (storing its own ranges would pass the size target).
    if (opener !== players - 2 || players === 2) return 'bigBlind';
    return 'bigBlindAgainstSmallBlind';
  }
  return 'late';
}

/**
 * How the one seat standing for every seat of kind `seat` answers an open to `size`: the range it
 * holds before acting (`from`, a weight per hand) and its answer chances per hand, with `opens`
 * the calls table that prices the open it faces.
 */
export function presentedAnswer(
  profile: Profile,
  opens: CallsTable,
  seat: AnsweringSeat,
  size: number,
) {
  // One presented range stands for every limper: the first seat's limps (MOST_BEHIND players
  // behind it) are the reference. Seats differ only when `positional` is above 0, which moves
  // hands from limping to raising while `plays` stays fixed.
  const from = seat.range === 'fresh' ? ALL_HANDS : limpedRange(profile, MOST_BEHIND);
  const open: Presented = { action: 'open', behind: seat.raiserBehind };
  const spot = answeringSpot(seat, size);
  return { from, ...answerTo(profile, opens, open, spot, from, spot.behind > 0) };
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
  const { from, raise } = presentedAnswer(profile, opens, seat, size);
  return weighted(raise, from);
}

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
