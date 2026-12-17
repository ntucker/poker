import type { RaiseTo } from '../decision/decision';

/**
 * Pre-flop policy numbers: every size the app tells the player and every line it draws in
 * blinds lives here or in `rules.ts`. Sources are cited per value; where sources differ, the
 * tighter value was taken. The sizes are published opinions, not computed, until a computed
 * opponent model generates them. `DEEP_STACK_BLINDS` alone follows from the set odds.
 */

/**
 * An open raise is 4 blinds, plus 1 for each player who called before you.
 * PokerStrategy, "How to Play Before the Flop" (raise 4 big blinds + 1 per limper), and
 * PokerNews, "Preflop Raising in Live $1/$2" (4x plus one per limper in live games).
 */
export const OPEN_BLINDS = 4;
export const OPEN_PER_CALLER_BLINDS = 1;

/**
 * A raise over someone else's raise is 3 times theirs, plus 1 time theirs for each player who
 * called it. PokerStrategy, "How to Play Before the Flop".
 */
export const RERAISE_TIMES = 3;
export const RERAISE_PER_CALLER_TIMES = 1;

/** The raise the app tells the player to make, given the callers before them. */
export function openTo(callers: number): RaiseTo {
  return { blinds: OPEN_BLINDS + OPEN_PER_CALLER_BLINDS * callers };
}

export function reraiseTo(callers: number): RaiseTo {
  return { timesTheirRaise: RERAISE_TIMES + RERAISE_PER_CALLER_TIMES * callers };
}

/**
 * A raise up to this many blinds counts as small: the 4-blind open above with one caller. A
 * re-raise counts as small up to this many times the raise before it.
 */
export const SMALL_RAISE_MAX_BLINDS = 5;
export const SMALL_RERAISE_MAX_TIMES = 3;

/** How deep the stacks are, in two levels: only whether a call can pay off later matters. */
export const STACK_DEPTHS = ['short', 'deep'] as const;
export type StackDepth = (typeof STACK_DEPTHS)[number];

export function isStackDepth(value: unknown): value is StackDepth {
  return STACK_DEPTHS.includes(value as StackDepth);
}

/**
 * Deep means you and the raiser each have at least this many blinds: 20 times a 4-blind raise.
 * PokerStrategy, "How to Play Before the Flop": call a raise with a small pair only when both
 * stacks are at least 20 times the call.
 */
export const DEEP_STACK_BLINDS = 80;

/**
 * Most cash games buy in for 100 blinds, so stacks are taken as deep until the player says
 * otherwise.
 */
export const DEFAULT_STACK: StackDepth = 'deep';

/** How often the raiser raises before the flop: a trait of the raiser, not of the hand. */
export const RAISES_LEVELS = ['rarely', 'sometimes', 'aLot'] as const;
export type RaisesLevel = (typeof RAISES_LEVELS)[number];
export const DEFAULT_RAISES: RaisesLevel = 'sometimes';

export function isRaisesLevel(value: unknown): value is RaisesLevel {
  return RAISES_LEVELS.includes(value as RaisesLevel);
}
