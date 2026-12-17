/** Card ranks from highest to lowest; T is the ten. */
export const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'] as const;
export type Rank = (typeof RANKS)[number];

export const SUITS = ['s', 'h', 'd', 'c'] as const;
export type Suit = (typeof SUITS)[number];

export interface Card {
  readonly rank: Rank;
  readonly suit: Suit;
}

/** All 52 cards, suit by suit, each suit ace down to two. */
export const DECK: readonly Card[] = SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));

export function sameCard(a: Card, b: Card): boolean {
  return a.rank === b.rank && a.suit === b.suit;
}

/**
 * One of the 169 distinct starting hands: two ranks, highest first, and whether
 * the cards share a suit. A pair is never suited.
 */
export interface Hand {
  readonly high: Rank;
  readonly low: Rank;
  readonly suited: boolean;
}

/** A rank as printed on a card: 10 for the ten. */
export function rankText(rank: Rank): string {
  return rank === 'T' ? '10' : rank;
}

/** A rank's strength: 14 for the ace down to 2. */
export function rankValue(rank: Rank): number {
  return 14 - RANKS.indexOf(rank);
}

/** The starting hand two ranks make, in either order. */
export function handOf(a: Rank, b: Rank, suited: boolean): Hand {
  const [high, low] = rankValue(a) >= rankValue(b) ? [a, b] : [b, a];
  return { high, low, suited: suited && high !== low };
}

/** The starting hand two dealt cards make. */
export function handOfCards(a: Card, b: Card): Hand {
  return handOf(a.rank, b.rank, a.suit === b.suit);
}

/**
 * The hand's short code, "AKs", "AKo" or "77": a key for lookups and links.
 * Screens show a hand as cards with `HandCards`; lint keeps this out of them.
 */
export function handKey(hand: Hand): string {
  if (hand.high === hand.low) return hand.high + hand.low;
  return hand.high + hand.low + (hand.suited ? 's' : 'o');
}

/**
 * Two cards that make the hand, with suits that show suited or not: spades
 * for both when suited, spades and hearts when not.
 */
export function cardsOf(hand: Hand): readonly [Card, Card] {
  return [
    { rank: hand.high, suit: 's' },
    { rank: hand.low, suit: hand.suited ? 's' : 'h' },
  ];
}

/**
 * All 169 starting hands as the 13 by 13 chart lays them out: row and column
 * follow RANKS, pairs sit on the diagonal, suited hands above it and offsuit
 * hands below.
 */
export const CHART: readonly (readonly Hand[])[] = RANKS.map((rowRank, row) =>
  RANKS.map((colRank, col) => handOf(rowRank, colRank, col > row)),
);

/** The 169 starting hands in chart order, row by row: a hand's place here is its index. */
export const HANDS: readonly Hand[] = CHART.flat();

const HAND_INDEX = new Map(HANDS.map((hand, index) => [handKey(hand), index]));

/** A starting hand's place in `HANDS`. Throws for a hand not in the chart, such as low card first. */
export function handIndex(hand: Hand): number {
  const index = HAND_INDEX.get(handKey(hand));
  if (index === undefined) throw new RangeError(`${handKey(hand)} is not a starting hand`);
  return index;
}

/** The starting hand a short code names, such as "AKs": the inverse of `handKey`. */
export function handOfKey(key: string): Hand {
  const index = HAND_INDEX.get(key);
  if (index === undefined) throw new RangeError(`${key} is not a starting hand`);
  return HANDS[index]!;
}

/** Two different cards drawn at random from a full deck. */
export function dealTwo(random: () => number = Math.random): readonly [Card, Card] {
  const pick = (n: number) => Math.floor(random() * n);
  const first = pick(52);
  let second = pick(51);
  if (second >= first) second++;
  return [DECK[first]!, DECK[second]!];
}

/** All two-card deals from a 52-card deck. */
export const TOTAL_DEALS = 1326;

/** Two-card deals that make the hand: 6 for a pair, 4 suited, 12 offsuit. */
export function dealsOf(hand: Hand): number {
  if (hand.high === hand.low) return 6;
  return hand.suited ? 4 : 12;
}

/** How far apart the two ranks are: 0 for a pair, 1 for connected cards. */
export function rankGap(hand: Hand): number {
  return rankValue(hand.high) - rankValue(hand.low);
}
