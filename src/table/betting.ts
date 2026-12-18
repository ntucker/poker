/**
 * The one set of no-limit betting rules (part 2 of `docs/plans/opponent-model.md`, after TDA
 * Rules 45 and 49): whose turn it is, which actions a seat may take, and the round after it takes
 * one. The player's candidate actions and every simulated answer are to go through here, and so
 * is the seat walk once it records amounts (piece D). Until then the walk's `playRound` in
 * `hand.ts` keeps a twin of these turn rules over actions without amounts (`hasTurn` and
 * `anotherCanAnswer` here; Raise not offered when no other seat can answer): a change to one,
 * such as how a short all-in reopens raising, must be made to the other. Amounts are in big blinds.
 */

import type { Blinds } from './order';

/** One seat in a betting round. */
export interface BettingSeat {
  /** Chips not yet put in. */
  readonly behind: number;
  /** Chips put in this round, blinds included. */
  readonly put: number;
  readonly folded: boolean;
  /** The bet when the seat last acted; absent until it acts (posting a blind is not acting). */
  readonly actedAt?: number;
}

export interface BettingRound {
  /** Seats in any order; a seat is its index. */
  readonly seats: readonly BettingSeat[];
  /** The most any seat has put in: what everyone must match. */
  readonly bet: number;
  /** The size of the last full raise: the least the next raise adds. */
  readonly fullRaise: number;
}

/** A raise names the total its seat puts in this round, as a player says "raise to 4". */
export type BettingAction =
  | { readonly kind: 'fold' }
  | { readonly kind: 'check' }
  | { readonly kind: 'call' }
  | { readonly kind: 'raise'; readonly to: number };

/** What a seat may do now. */
export interface BettingOptions {
  /**
   * Chips a call adds, at most the seat's own. 0 means the seat owes nothing: it may check, and
   * may not fold; otherwise it may call or fold, and may not check.
   */
  readonly call: number;
  /** The totals a raise may reach, or absent when raising is not allowed. */
  readonly raise?: {
    /** The least a raise may reach: all-in when the seat has less than a full raise. */
    readonly min: number;
    /** All-in. */
    readonly allIn: number;
  };
}

const SMALL_BLIND = 0.5;
const BIG_BLIND = 1;
/** Amounts are fractions of a blind; this absorbs float error when comparing them. */
const EPSILON = 1e-9;

/** A pre-flop round with the blinds posted: a seat short of its blind posts all it has. */
export function preflopRound(stacks: readonly number[], blinds: Blinds): BettingRound {
  const seats = stacks.map((stack, seat) => {
    const blind = seat === blinds.big ? BIG_BLIND : seat === blinds.small ? SMALL_BLIND : 0;
    const put = Math.min(blind, stack);
    return { behind: stack - put, put, folded: false };
  });
  return { seats, bet: BIG_BLIND, fullRaise: BIG_BLIND };
}

/**
 * Whether `seat` still has to act this round: it is in with chips behind, some other seat is
 * still in, and it either owes chips or has not acted yet (the big blind's option) while
 * another seat could still answer a raise. The round is over when no seat has a turn; which
 * seat goes next is the acting order's to say.
 */
export function hasTurn(round: BettingRound, seat: number): boolean {
  const me = round.seats[seat];
  if (!me) throw new RangeError(`no seat ${seat}`);
  if (me.folded || me.behind <= EPSILON) return false;
  if (!round.seats.some((s, i) => i !== seat && !s.folded)) return false;
  if (round.bet - me.put > EPSILON) return true;
  return me.actedAt === undefined && anotherCanAnswer(round, seat);
}

/** What `seat` may do now. Throws for a seat without a turn (`hasTurn`). */
export function optionsOf(round: BettingRound, seat: number): BettingOptions {
  const me = seatOf(round, seat);
  const owed = round.bet - me.put;
  const call = owed > EPSILON ? Math.min(owed, me.behind) : 0;
  const allIn = me.put + me.behind;
  // The least a raise reaches is the bet plus the last full raise, or all-in when short of it.
  return mayRaise(round, seat, me)
    ? { call, raise: { min: Math.min(round.bet + round.fullRaise, allIn), allIn } }
    : { call };
}

/**
 * The raise totals of `candidates` that `seat` may make: those from the minimum raise up to
 * below all-in, then all-in whenever raising is allowed, even below the minimum (a short
 * stack's only raise is its all-in). Empty when raising is not allowed; throws, like `optionsOf`,
 * for a seat without a turn.
 */
export function legalRaises(
  round: BettingRound,
  seat: number,
  candidates: readonly number[],
): number[] {
  const raise = optionsOf(round, seat).raise;
  if (!raise) return [];
  const below = candidates.filter((to) => to >= raise.min - EPSILON && to < raise.allIn - EPSILON);
  return [...new Set(below), raise.allIn];
}

/** The round after `seat` takes `action`. Throws on an action the rules do not allow. */
export function afterAction(
  round: BettingRound,
  seat: number,
  action: BettingAction,
): BettingRound {
  const options = optionsOf(round, seat);
  const me = round.seats[seat]!;
  const update = (changes: Partial<BettingSeat>, bet = round.bet, fullRaise = round.fullRaise) => ({
    seats: round.seats.map((s, i) => (i === seat ? { ...s, ...changes } : s)),
    bet,
    fullRaise,
  });
  switch (action.kind) {
    case 'fold':
      if (options.call === 0) throw new RangeError(`seat ${seat} owes nothing: check, not fold`);
      return update({ folded: true });
    case 'check':
      if (options.call > 0)
        throw new RangeError(`seat ${seat} owes ${options.call}: it cannot check`);
      return update({ actedAt: round.bet });
    case 'call':
      if (options.call === 0) throw new RangeError(`seat ${seat} owes nothing: check, not call`);
      return update({
        behind: me.behind - options.call,
        put: me.put + options.call,
        actedAt: round.bet,
      });
    case 'raise': {
      const { raise } = options;
      const { to } = action;
      if (!raise) throw new RangeError(`seat ${seat} may not raise now`);
      if (to < raise.min - EPSILON || to > raise.allIn + EPSILON) {
        throw new RangeError(
          `seat ${seat} may raise to ${raise.min} up to ${raise.allIn}, not ${to}`,
        );
      }
      const added = to - round.bet;
      // A raise short of a full one (an all-in for less) does not move the minimum.
      const fullRaise = added >= round.fullRaise - EPSILON ? added : round.fullRaise;
      return update({ behind: raise.allIn - to, put: to, actedAt: to }, to, fullRaise);
    }
  }
}

/**
 * A seat may raise when it has chips beyond a call, some other seat still in has chips behind,
 * and either it has not acted yet or the bet has grown since it last acted by at least a full
 * raise. That growth counts every all-in since, so two short all-ins can reopen raising.
 */
function mayRaise(round: BettingRound, seat: number, me: BettingSeat): boolean {
  if (me.put + me.behind <= round.bet + EPSILON) return false;
  if (!anotherCanAnswer(round, seat)) return false;
  return me.actedAt === undefined || round.bet - me.actedAt >= round.fullRaise - EPSILON;
}

/** Whether a seat other than `seat` is still in with chips behind, so a raise could be answered. */
function anotherCanAnswer(round: BettingRound, seat: number): boolean {
  return round.seats.some((s, i) => i !== seat && !s.folded && s.behind > EPSILON);
}

/** The seat whose turn it is; throws when `seat` has no turn now. */
function seatOf(round: BettingRound, seat: number): BettingSeat {
  if (!hasTurn(round, seat)) throw new RangeError(`seat ${seat} has no turn now`);
  return round.seats[seat]!;
}
