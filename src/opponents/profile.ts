/**
 * How an opponent plays before the flop, as numbers (parts 1 and 2 of
 * `docs/plans/opponent-model.md`): a profile of settings with stated meanings, and the chance each
 * hand takes each action that those settings give. Chances are per hand (169, in `HANDS` order):
 * a range takes every holding of a hand alike, so `perHolding` spreads them over the 1,326.
 */
import { dealsOf, handIndex, handOfKey, HANDS, TOTAL_DEALS } from '../hands/cards';
import { HAND_OF_HOLDING } from '../hands/holdings';
import calibration from './math/calibration.json';
import orders from './math/orders.json';
import { AFTER_FLOP_LEVELS, type AfterFlopLevel } from './math/afterFlop';
import { topShare, type HandOrder, type PerHolding } from './range';
import { RAISES_LEVELS, type RaisesLevel } from './traits';

/** A number per hand, in `HANDS` order: a chance, or a weight. */
export type PerHand = Float64Array;

/** One opponent's settings (part 1's table). Shares count holdings, so AA is 6 of 1,326. */
export interface Profile {
  /** Share of hands put in voluntarily when nobody raised before them. */
  readonly plays: number;
  /** Share of hands raised when nobody raised before them, with 8 players behind. */
  readonly raises: number;
  /** How much `raises` grows with fewer players behind; 0 = not at all. */
  readonly positional: number;
  /** Their usual raise, in blinds. */
  readonly opensTo: number;
  /** Share of the hands that continue facing a raise that re-raise (to 3 times the raise). */
  readonly reraises: number;
  /** Share of raises made with hands from outside the raising range. */
  readonly tricky: number;
  /** Blinds they will lose on average and still call a raise. */
  readonly gives: number;
  /** Share of all hands, the strongest, that call any size; never more than `plays`. */
  readonly sticky: number;
  /** How they play after the flop. */
  readonly afterFlop: AfterFlopLevel;
  /** Which hand order their ranges are cut from. */
  readonly likesDraws: AfterFlopLevel;
}

/**
 * The calibrated default (part 1, "Where the defaults come from"): `plays` and `raises` are set
 * by `scripts/calibrate.ts` so that a 9-player table of this profile plays 37% and raises 6% of
 * hands, as the 2017 PokerNews sample of Las Vegas $1/$2 games did. The other values are the
 * plan's; `UNCALIBRATED` is what calibration starts from and is part of its fingerprint.
 */
export const UNCALIBRATED: Omit<Profile, 'plays' | 'raises'> = {
  positional: 0,
  opensTo: 5,
  reraises: 0.04,
  tricky: 0.05,
  gives: 1,
  sticky: 0.1,
  afterFlop: 'default',
  likesDraws: 'default',
};

export const DEFAULT_PROFILE: Profile = {
  ...UNCALIBRATED,
  plays: calibration.plays,
  raises: calibration.raises,
};

/** The three levels a player can pick for each setting, least first (part 1's table). */
export const LEVELS: {
  readonly [Key in keyof Profile]: readonly [Profile[Key], Profile[Key], Profile[Key]];
} = {
  plays: [0.25, DEFAULT_PROFILE.plays, 0.6],
  raises: [0.03, DEFAULT_PROFILE.raises, 0.12],
  positional: [0, 0.5, 1],
  opensTo: [3, 5, 8],
  reraises: [0.02, 0.04, 0.12],
  tricky: [0, 0.05, 0.2],
  gives: [0, 1, 3],
  sticky: [0, 0.1, 0.3],
  afterFlop: AFTER_FLOP_LEVELS,
  likesDraws: AFTER_FLOP_LEVELS,
};

/** The `raises` setting a seat's `raises` trait stands for: its levels are the setting's. */
export function raisesSetting(level: RaisesLevel): number {
  return LEVELS.raises[RAISES_LEVELS.indexOf(level)]!;
}

/** The hand orders of `orders.json`, as places in `HANDS`, best first. */
const HAND_ORDERS: Readonly<Record<AfterFlopLevel, Int16Array>> = Object.fromEntries(
  AFTER_FLOP_LEVELS.map((level) => {
    const order: HandOrder = orders.orders[level].order.map(handOfKey);
    topShare(order, 1); // checks it lists each hand once
    return [level, Int16Array.from(order, handIndex)];
  }),
) as unknown as Record<AfterFlopLevel, Int16Array>;

/** Two-card deals of each hand, in `HANDS` order. */
const DEALS = Float64Array.from(HANDS, dealsOf);

/**
 * How much of each hand the best `share` of all hands includes, from 0 to 1, in the profile's
 * hand order (part 1, `likesDraws`), counted in holdings as `topShare` counts them.
 */
export function topOfOrder(profile: Pick<Profile, 'likesDraws'>, share: number): PerHand {
  if (!(share >= 0 && share <= 1)) throw new RangeError(`a share runs 0 to 1, not ${share}`);
  const included = new Float64Array(HANDS.length);
  let room = share * TOTAL_DEALS;
  for (const h of HAND_ORDERS[profile.likesDraws]) {
    if (room <= 0) break;
    included[h] = Math.min(1, room / DEALS[h]!);
    room -= DEALS[h]!;
  }
  return included;
}

/** The chance of each action for each hand, in one situation. They add up to 1 per hand. */
export interface Chances {
  readonly raise: PerHand;
  readonly call: PerHand;
  readonly fold: PerHand;
}

/** A re-raise goes to this many times the raise it answers (part 1's table, `reraises`). */
export const RERAISE_TIMES = 3;

/** The most players behind a seat: `raises` is stated for this many (part 1). */
export const MOST_BEHIND = 8;

/** How much `raises` grows with `behind` players left to act: 1 with 8 behind, 1 + positional with 0. */
const positionalGrowth = (profile: Pick<Profile, 'positional'>, behind: number) =>
  1 + (profile.positional * (MOST_BEHIND - Math.min(behind, MOST_BEHIND))) / MOST_BEHIND;

/**
 * Part 1, "Opens": with nobody raised before them and `behind` players left, a seat raises the
 * top min(raises × m, plays) of hands and calls (limps) with the rest of its top `plays`; a
 * `tricky` share of the raises then moves onto the hands it would otherwise fold.
 */
export function openChances(profile: Profile, behind: number): Chances {
  const raisesShare = Math.min(profile.raises * positionalGrowth(profile, behind), profile.plays);
  const raise = topOfOrder(profile, raisesShare);
  const played = topOfOrder(profile, profile.plays);
  const call = played.map((p, h) => p - raise[h]!);
  const fold = played.map((p) => 1 - p);
  return withTricky(profile.tricky, { raise, call, fold }, ALL_HANDS);
}

/** Every hand, fully: the range of a seat that has not acted. */
export const ALL_HANDS: PerHand = new Float64Array(HANDS.length).fill(1);

/**
 * Moves a `tricky` share of the raising weight, evenly, onto the hands that would fold (part 1,
 * "Raises with weaker hands"). Weight is counted in holdings over `range` (how much of each hand
 * the seat may hold), so the share of raises made with weaker hands is `tricky`. A strong hand
 * that gives up raising still plays: it calls. With no folding hands nothing moves.
 */
function withTricky(tricky: number, { raise, call, fold }: Chances, range: PerHand): Chances {
  const folding = holdingsOf(fold, range);
  const raising = holdingsOf(raise, range);
  if (tricky === 0 || folding === 0 || raising === 0) return { raise, call, fold };
  // The moved weight is tricky × raising, or every folding hand when there are fewer; the strong
  // hands give up the same weight, so the raising weight stays the same.
  const moved = Math.min(tricky * raising, folding);
  const kept = 1 - moved / raising;
  const bluffs = moved / folding;
  return {
    raise: raise.map((r, h) => r * kept + fold[h]! * bluffs),
    call: call.map((c, h) => c + raise[h]! * (1 - kept)),
    fold: fold.map((f) => f * (1 - bluffs)),
  };
}

const logistic = (x: number) => 1 / (1 + Math.exp(-x));

/**
 * Part 2, "The chance of continuing": facing a raise, a hand continues with chance 1 in the top
 * min(sticky, plays) of hands, with logistic((EV_call + gives) / 1 blind) in the rest of the top
 * `plays`, and never outside it. `callValue` is each hand's EV_call in blinds.
 */
export function continueChances(profile: Profile, callValue: (hand: number) => number): PerHand {
  const played = topOfOrder(profile, profile.plays);
  const sticky = topOfOrder(profile, Math.min(profile.sticky, profile.plays));
  return played.map((p, h) =>
    p === 0 ? 0 : sticky[h]! + (p - sticky[h]!) * logistic(callValue(h) + profile.gives),
  );
}

/**
 * How a seat answers a raise (part 1, "Facing a raise"): each hand continues with chance
 * `continues`, and the top `reraises` share of the continuing weight re-raises. The weight is
 * counted over `range`, the seat's range before this answer (`ALL_HANDS` for a seat that has not
 * acted; its limping chances for a seat that limped), so a seat that limped re-raises with the
 * best of what it limped with. A `tricky` share of re-raises then moves onto folding hands.
 */
export function answerChances(profile: Profile, continues: PerHand, range: PerHand): Chances {
  let room = profile.reraises * holdingsOf(continues, range);
  const raise = new Float64Array(HANDS.length);
  for (const h of HAND_ORDERS[profile.likesDraws]) {
    if (room <= 0) break;
    const weight = continues[h]! * range[h]! * DEALS[h]!;
    if (weight === 0) continue;
    const taken = Math.min(weight, room);
    raise[h] = continues[h]! * (taken / weight);
    room -= taken;
  }
  const call = continues.map((c, h) => c - raise[h]!);
  const fold = continues.map((c) => 1 - c);
  return withTricky(profile.tricky, { raise, call, fold }, range);
}

/** A chance per hand as a likelihood per holding, for `Range.update`. */
export function perHolding(perHand: PerHand): PerHolding {
  const likelihood = new Float64Array(TOTAL_DEALS);
  for (let holding = 0; holding < TOTAL_DEALS; holding++) {
    likelihood[holding] = perHand[HAND_OF_HOLDING[holding]!]!;
  }
  return likelihood;
}

/**
 * Chances over a range as a weight per hand in holdings (the form `pairWeight` reads): how many
 * of each hand's holdings take the action, over `range` (how much of each hand the seat holds).
 */
export const weighted = (chances: PerHand, range: PerHand = ALL_HANDS): PerHand =>
  chances.map((c, h) => c * range[h]! * DEALS[h]!);

/** How many holdings, of 1,326, `chances` gives over `range`. */
function holdingsOf(chances: PerHand, range: PerHand): number {
  let sum = 0;
  for (let h = 0; h < HANDS.length; h++) sum += chances[h]! * range[h]! * DEALS[h]!;
  return sum;
}

/** The share of all hands (counted in holdings) that `chances` gives, over `range`. */
export const shareOfHands = (chances: PerHand, range: PerHand = ALL_HANDS): number =>
  holdingsOf(chances, range) / TOTAL_DEALS;
