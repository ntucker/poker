/**
 * After-flop policies (part 3 of `docs/plans/opponent-model.md`): for each street, each strength
 * of a player's own hand and each betting situation, the chance of each action. A policy sees
 * only its own cards and the bets, never another player's cards.
 */
import {
  canDraw,
  classOf,
  drawsOf,
  STREETS,
  STRENGTHS,
  type Street,
  type Strength,
} from './strength';

/**
 * The betting so far on this street, as the player about to act sees it. First to act and
 * facing a check choose between check and bet; facing a bet, between fold, call and raise;
 * facing a raise, between fold and call (one raise per street).
 */
export const SITUATIONS = ['first', 'facingCheck', 'facingBet', 'facingRaise'] as const;
export type Situation = (typeof SITUATIONS)[number];
export const FIRST = SITUATIONS.indexOf('first');
export const FACING_CHECK = SITUATIONS.indexOf('facingCheck');
export const FACING_BET = SITUATIONS.indexOf('facingBet');
export const FACING_RAISE = SITUATIONS.indexOf('facingRaise');

/** The actions open in each situation, in the order a policy lists their chances. */
export const ACTIONS = {
  first: ['check', 'bet'],
  facingCheck: ['check', 'bet'],
  facingBet: ['fold', 'call', 'raise'],
  facingRaise: ['fold', 'call'],
} as const satisfies Record<Situation, readonly string[]>;
/** An action's place in its situation's list, where a policy keeps its chance. */
export const CHECK = ACTIONS.first.indexOf('check');
export const BET = ACTIONS.first.indexOf('bet');
export const FOLD = ACTIONS.facingBet.indexOf('fold');
export const CALL = ACTIONS.facingBet.indexOf('call');
export const RAISE = ACTIONS.facingBet.indexOf('raise');
/** The most actions any situation offers. */
export const MAX_ACTIONS = Math.max(...Object.values(ACTIONS).map((options) => options.length));

/**
 * A policy as a flat table of chances, indexed by `policyIndex`. Entries for actions a situation
 * does not offer stay 0.
 */
export type Policy = Float64Array;

export const POLICY_SIZE = STREETS.length * STRENGTHS * SITUATIONS.length * MAX_ACTIONS;

/** Where the chances of a street, strength and situation start in a `Policy`. */
export function policyIndex(street: number, strength: Strength, situation: number): number {
  return ((street * STRENGTHS + strength) * SITUATIONS.length + situation) * MAX_ACTIONS;
}

/**
 * The chances one player acts with on one street, by situation: [check, bet] when first or
 * facing a check, [fold, call, raise] facing a bet, [fold, call] facing a raise.
 */
export interface Habits {
  readonly first: readonly [number, number];
  readonly facingCheck: readonly [number, number];
  readonly facingBet: readonly [number, number, number];
  readonly facingRaise: readonly [number, number];
}

/**
 * Builds a policy from habits by strength: `habits(cls, draws, street)` for every class, draw
 * flag and street. It asks for `draws` true only where `canDraw`: classes weaker than
 * `DRAW_CLASS`, before the river.
 */
export function policyOf(habits: (cls: number, draws: boolean, street: Street) => Habits): Policy {
  const policy = new Float64Array(POLICY_SIZE);
  STREETS.forEach((street, s) => {
    for (let strength = 0; strength < STRENGTHS; strength++) {
      const draws = drawsOf(strength) && canDraw(classOf(strength), s);
      const chances = habits(classOf(strength), draws, street);
      SITUATIONS.forEach((situation, i) => {
        const row = chances[situation];
        // Written as a negation so NaN, which fails every comparison, is rejected too.
        if (row.some((p) => !(p >= 0 && p <= 1))) {
          throw new RangeError(`${street} ${situation}: chances must be from 0 to 1, not ${row}`);
        }
        const total = row.reduce((sum, p) => sum + p, 0);
        if (Math.abs(total - 1) > 1e-9) {
          throw new RangeError(`${street} ${situation}: chances add to ${total}, not 1`);
        }
        policy.set(row, policyIndex(s, strength, i));
      });
    }
  });
  return policy;
}

/** A seat's after-flop play: its table, and whether it is a habit table (see `actionChance`). */
export interface SeatPolicy {
  readonly table: Policy;
  /**
   * Whether the table holds habits, as every opponent's does, rather than the trained best
   * response, whose choices already weigh each price.
   */
  readonly habits: boolean;
}

/** What a seat sees when it acts: the situation, and facing a bet what it costs. */
export interface Spot {
  readonly situation: number;
  /**
   * Facing a bet or raise: its price (the call over the pot after the call) as a share of the
   * price at the full sizes. Below 1 only when a bet or raise was capped by the stack.
   */
  readonly price: number;
  /** Facing a bet: whether a raise would add chips. Where it would not, a raise's chance calls. */
  readonly canRaise: boolean;
}

/** Each situation's action indices, in the order a policy lists their chances. */
const ACTION_INDICES = SITUATIONS.map((situation) => ACTIONS[situation].map((_, a) => a));
const FOLD_OR_CALL: readonly number[] = [FOLD, CALL];
const SINGLE_ACTION = Array.from({ length: MAX_ACTIONS }, (_, a): readonly number[] => [a]);
const CALL_AND_RAISE: readonly number[] = [CALL, RAISE];

/** Whether `spot` faces a bet that a raise could not add chips to. */
const raiseClosed = (spot: Pick<Spot, 'situation' | 'canRaise'>) =>
  spot.situation === FACING_BET && !spot.canRaise;

/** The actions a seat can take at `spot`, in table order: a raise only where it adds chips. */
export const openActions = (spot: Pick<Spot, 'situation' | 'canRaise'>): readonly number[] =>
  raiseClosed(spot) ? FOLD_OR_CALL : ACTION_INDICES[spot.situation]!;

/**
 * The table entries that taking `action` at `spot` stands for: a call where a raise is closed
 * also takes the raise's chance (see `actionChance`).
 */
export const creditedActions = (
  spot: Pick<Spot, 'situation' | 'canRaise'>,
  action: number,
): readonly number[] =>
  raiseClosed(spot) && action === CALL ? CALL_AND_RAISE : SINGLE_ACTION[action]!;

/**
 * The chance `seat` takes `action` at `spot` on `street` with `strength`. A habit table's fold
 * chances are for bets and raises at the full sizes; facing a cheaper one, capped by the stack,
 * it folds only `spot.price` of that chance and calls the rest, so no player folds as often to a
 * tiny all-in as to a full raise.
 */
export function actionChance(
  seat: SeatPolicy,
  street: number,
  strength: Strength,
  spot: Spot,
  action: number,
): number {
  const { table } = seat;
  const at = policyIndex(street, strength, spot.situation);
  if (raiseClosed(spot) && action === RAISE) return 0;
  let chance = 0;
  for (const credited of creditedActions(spot, action)) chance += table[at + credited]!;
  if (!seat.habits || spot.price === 1 || spot.situation < FACING_BET) return chance;
  const folds = table[at + FOLD]!;
  if (action === FOLD) return folds * spot.price;
  return action === CALL ? chance + folds * (1 - spot.price) : chance;
}
