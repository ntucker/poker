/**
 * Scores the best poker hand of up to five cards among up to seven. Cards are numbers
 * 0 to 51: `suit * 13 + rank`, rank 0 for a two up to 12 for an ace. A higher
 * score is a better hand, and equal scores split the pot.
 */

import { RANKS, rankValue, SUITS, type Card } from '../cards';

/** Hand categories, worst to best; a score's category sits above bit 20. */
export const CATEGORIES = [
  'high-card',
  'pair',
  'two-pair',
  'three-of-a-kind',
  'straight',
  'flush',
  'full-house',
  'four-of-a-kind',
  'straight-flush',
] as const;
export type Category = (typeof CATEGORIES)[number];

const ACE = 12;

export function cardOf(rank: number, suit: number): number {
  return suit * 13 + rank;
}

/** A screen card as the evaluator's number: `cardOfNumber` converts back. */
export function cardNumber(card: Card): number {
  return cardOf(rankValue(card.rank) - 2, SUITS.indexOf(card.suit));
}

/** The evaluator's number as a screen card: the inverse of `cardNumber`. */
export function cardOfNumber(card: number): Card {
  return { rank: RANKS[ACE - (card % 13)]!, suit: SUITS[Math.floor(card / 13)]! };
}

export function categoryOf(score: number): Category {
  return CATEGORIES[categoryLevel(score)]!;
}

/** A score's category as its place in `CATEGORIES`: 0 for high card up to 8. */
export function categoryLevel(score: number): number {
  return score >> 20;
}

/*
 * Ranks are kept as 13-bit masks, a bit per rank, so most of the work is a
 * table lookup. Every 13-bit mask's answers are worked out once, at load.
 */
const MASKS = 1 << 13;
/** The highest rank in a mask. */
const TOP = new Int8Array(MASKS);
/** How many ranks a mask holds. */
const COUNT = new Int8Array(MASKS);
/** The top rank of a five-in-a-row in a mask, the wheel being five-high, or -1. */
const STRAIGHT = new Int8Array(MASKS);
/** A mask's five highest ranks, packed 4 bits each, highest first, short masks padded with 0. */
const TOP_FIVE = new Int32Array(MASKS);
for (let mask = 1; mask < MASKS; mask++) {
  TOP[mask] = 31 - Math.clz32(mask);
  COUNT[mask] = COUNT[mask & (mask - 1)]! + 1;
  let packed = 0;
  let taken = 0;
  for (let r = ACE; r >= 0 && taken < 5; r--) {
    if ((mask >> r) & 1) {
      packed = packed * 16 + r;
      taken++;
    }
  }
  TOP_FIVE[mask] = packed * 16 ** (5 - taken);
  const withLowAce = (mask << 1) | ((mask >> ACE) & 1);
  STRAIGHT[mask] = -1;
  for (let top = ACE + 1; top >= 4; top--) {
    const run = 0x1f << (top - 4);
    if ((withLowAce & run) === run) {
      STRAIGHT[mask] = top - 1;
      break;
    }
  }
}

/** The top `count` ranks of a mask, packed into `count` 4-bit digits. */
const topOf = (mask: number, count: number) => TOP_FIVE[mask]! >> (4 * (5 - count));

/**
 * Cards dealt so far, as rank masks: ranks seen at least once, twice, three
 * and four times, then one mask per suit. Fill it with `add`; copy a board's
 * with `set` to score several players against one board.
 */
export type Dealt = Int32Array;

export function dealt(): Dealt {
  return new Int32Array(8);
}

export function add(hand: Dealt, card: number): void {
  const rank = card % 13;
  const bit = 1 << rank;
  hand[3]! |= hand[2]! & bit;
  hand[2]! |= hand[1]! & bit;
  hand[1]! |= hand[0]! & bit;
  hand[0]! |= bit;
  hand[4 + (card - rank) / 13]! |= bit;
}

/** The score of the best five cards among those dealt (at most seven). */
export function scoreOf(hand: Dealt): number {
  for (let suit = 4; suit < 8; suit++) {
    const ranks = hand[suit]!;
    // A suit with five cards rules out four of a kind and a full house in seven cards.
    if (COUNT[ranks]! >= 5) {
      const top = STRAIGHT[ranks]!;
      return top >= 0 ? (8 << 20) | (top << 16) : (5 << 20) | TOP_FIVE[ranks]!;
    }
  }
  const any = hand[0]!;
  const twice = hand[1]!;
  const thrice = hand[2]!;
  const four = hand[3]!;
  if (four) {
    const quad = TOP[four]!;
    return (7 << 20) | (quad << 16) | (topOf(any & ~(1 << quad), 1) << 12);
  }
  if (thrice) {
    const trips = TOP[thrice]!;
    const rest = twice & ~(1 << trips);
    // A second three of a kind or a pair fills the house.
    if (rest) return (6 << 20) | (trips << 16) | (TOP[rest]! << 12);
  }
  const top = STRAIGHT[any]!;
  if (top >= 0) return (4 << 20) | (top << 16);
  if (thrice) {
    const trips = TOP[thrice]!;
    return (3 << 20) | (trips << 16) | (topOf(any & ~(1 << trips), 2) << 8);
  }
  if (twice) {
    const high = TOP[twice]!;
    const rest = twice & ~(1 << high);
    if (rest) {
      const low = TOP[rest]!;
      return (
        (2 << 20) | (high << 16) | (low << 12) | (topOf(any & ~(1 << high) & ~(1 << low), 1) << 8)
      );
    }
    return (1 << 20) | (high << 16) | (topOf(any & ~(1 << high), 3) << 4);
  }
  return TOP_FIVE[any]!;
}

/** The score of two hole cards on a board, using `scratch` as working space. */
export function scoreWith(scratch: Dealt, board: Dealt, a: number, b: number): number {
  scratch.set(board);
  add(scratch, a);
  add(scratch, b);
  return scoreOf(scratch);
}

/** Scores up to seven cards at once. */
export function evaluate(cards: readonly number[]): number {
  const hand = dealt();
  for (const card of cards) add(hand, card);
  return scoreOf(hand);
}
