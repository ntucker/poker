import { dealsOf, handIndex, HANDS, TOTAL_DEALS, type Hand } from '../hands/cards';
import { HOLDINGS_OF_HAND, holdsAny, meetings } from '../hands/holdings';

/**
 * The 169 starting hands, best first, by one score (part 1 of `docs/plans/opponent-model.md`),
 * so that "the top 12%" names one exact set of holdings.
 */
export type HandOrder = readonly Hand[];

/**
 * A number for each of the 1,326 holdings, indexed as `HOLDINGS`: a likelihood, or how much of
 * each holding a share of hands includes.
 */
export type PerHolding = Float64Array;

/**
 * How much of each holding the best `share` of all hands includes, counted in holdings: the
 * top 12% is 0.12 × 1,326 = 159.12 holdings. Whole hands are taken in `order` until the next
 * would pass the count; that hand is included in part, the same part of each of its holdings,
 * so no suit is favored.
 */
export function topShare(order: HandOrder, share: number): PerHolding {
  checkShare(share);
  checkOrder(order);
  const included = new Float64Array(TOTAL_DEALS);
  let room = share * TOTAL_DEALS;
  for (const hand of order) {
    if (room <= 0) break;
    const part = Math.min(1, room / dealsOf(hand));
    for (const holding of HOLDINGS_OF_HAND[handIndex(hand)]!) included[holding] = part;
    room -= dealsOf(hand);
  }
  return included;
}

/** The holdings between the best `from` and the best `to` share of all hands in `order`. */
export function band(order: HandOrder, from: number, to: number): PerHolding {
  if (from > to) throw new RangeError(`a band runs from the smaller share, not ${from} to ${to}`);
  const top = topShare(order, to);
  const above = topShare(order, from);
  return top.map((part, holding) => part - above[holding]!);
}

/** A range as a band of a hand order: from the best `from` share to the best `to` share. */
export interface Band {
  readonly from: number;
  readonly to: number;
}

/** Hands best first by `score` (one number per hand, in chart order), ties in chart order. */
export const orderBy = (score: ArrayLike<number>): HandOrder =>
  HANDS.map((hand, h) => ({ hand, h }))
    .sort((a, b) => score[b.h]! - score[a.h]! || a.h - b.h)
    .map(({ hand }) => hand);

/**
 * How many hands fall on different sides of any of `cuts` (shares of all hands) in the two
 * orders. Near-tied hands that swap places without crossing a cut do not count.
 */
export const crossing = (a: HandOrder, b: HandOrder, cuts: readonly number[]): number =>
  crossedHands(a, b, cuts).length;

/** The hands that fall on different sides of any of `cuts` in the two orders, in chart order. */
export function crossedHands(a: HandOrder, b: HandOrder, cuts: readonly number[]): Hand[] {
  const crossed = new Set<Hand>();
  for (const cut of cuts) {
    const inA = topShare(a, cut);
    const inB = topShare(b, cut);
    HANDS.forEach((hand, h) => {
      const holding = HOLDINGS_OF_HAND[h]![0]!;
      if (inA[holding] !== inB[holding]) crossed.add(hand);
    });
  }
  return HANDS.filter((hand) => crossed.has(hand));
}

/**
 * A band of `order` as a weight per hand (chart order): how much of each holding the band
 * includes, times the hand's holdings.
 */
export function handWeights(order: HandOrder, { from, to }: Band): Float64Array {
  const included = band(order, from, to);
  return Float64Array.from(HANDS, (hand, h) => included[HOLDINGS_OF_HAND[h]![0]!]! * dealsOf(hand));
}

let anyHandWeights: Float64Array | undefined;
/** Every hand in full, as `handWeights` gives: a random hand, whatever the order. */
export function anyHand(): Float64Array {
  anyHandWeights ??= handWeights(HANDS, { from: 0, to: 1 });
  return anyHandWeights;
}

/**
 * How much hand `theirs` weighs against hand `mine` in `range` (a weight per hand, as
 * `handWeights` gives): the share of its holdings the range includes, times how often the two
 * hands meet in one deck.
 */
export function pairWeight(range: Float64Array, mine: number, theirs: number): number {
  return (range[theirs]! / dealsOf(HANDS[theirs]!)) * meetings(mine, theirs);
}

/** Smallest share of an action's average rate a likelihood keeps (part 1, the 2% floor). */
const FLOOR_OF_AVERAGE = 0.02;
/** The least any likelihood keeps, even for an action whose average rate is 0. */
const FLOOR = 0.001;

/**
 * What one player may hold: a weight for each holding, summing to 1, zero for holdings that use
 * a card the player can see. Seeing an action updates it; it never changes in place.
 */
export class Range {
  readonly #weights: PerHolding;

  private constructor(weights: PerHolding) {
    this.#weights = weights;
  }

  /** A copy of the weights: a new array each call, so no caller can change this range. */
  weights(): PerHolding {
    return this.#weights.slice();
  }

  /** Every holding without a `dead` card (evaluator numbers) equally likely. */
  static random(dead: readonly number[] = []): Range {
    const weights = new Float64Array(TOTAL_DEALS);
    for (let holding = 0; holding < TOTAL_DEALS; holding++) {
      if (!holdsAny(holding, dead)) weights[holding] = 1;
    }
    return new Range(normalize(weights));
  }

  /** The chance this player holds one of the holdings `included` marks, counting parts. */
  chanceOf(included: PerHolding): number {
    let chance = 0;
    for (let holding = 0; holding < TOTAL_DEALS; holding++) {
      chance += this.#weights[holding]! * included[holding]!;
    }
    return chance;
  }

  /**
   * The range after this player takes an action that holding h takes with chance
   * `likelihood[h]`, believed to degree `trust`: 1 believes it, ½ is unsure, 0 ignores it.
   * Each weight becomes weight × (t × L(h) + (1 − t) × P(action)), where P(action) is the
   * action's average rate over this range and L is floored at 2% of that rate and at 0.001, so
   * an action the model thinks impossible still leaves positive weights (part 1).
   */
  update(likelihood: PerHolding, trust: number): Range {
    if (likelihood.length !== TOTAL_DEALS || likelihood.some((l) => !(l >= 0 && l <= 1))) {
      throw new RangeError('a likelihood is a chance from 0 to 1 for each of the 1,326 holdings');
    }
    if (!(trust >= 0 && trust <= 1)) throw new RangeError(`trust runs 0 to 1, not ${trust}`);
    if (trust === 0) return this;
    const average = this.chanceOf(likelihood);
    const floor = Math.max(FLOOR_OF_AVERAGE * average, FLOOR);
    const weights = new Float64Array(TOTAL_DEALS);
    for (let holding = 0; holding < TOTAL_DEALS; holding++) {
      const seen = trust * Math.max(likelihood[holding]!, floor) + (1 - trust) * average;
      weights[holding] = this.#weights[holding]! * seen;
    }
    return new Range(normalize(weights));
  }
}

/** Scales `weights` in place to sum to 1. */
function normalize(weights: PerHolding): PerHolding {
  let total = 0;
  for (let holding = 0; holding < TOTAL_DEALS; holding++) total += weights[holding]!;
  for (let holding = 0; holding < TOTAL_DEALS; holding++)
    weights[holding] = weights[holding]! / total;
  return weights;
}

function checkShare(share: number) {
  if (!(share >= 0 && share <= 1)) throw new RangeError(`a share runs 0 to 1, not ${share}`);
}

function checkOrder(order: HandOrder) {
  if (order.length !== HANDS.length || new Set(order.map(handIndex)).size !== HANDS.length) {
    throw new RangeError('a hand order lists each of the 169 starting hands once');
  }
}
