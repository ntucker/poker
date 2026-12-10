/**
 * Scores the best five-card poker hand in seven cards. Cards are numbers
 * 0 to 51: `suit * 13 + rank`, rank 0 for a two up to 12 for an ace. A higher
 * score is a better hand, and equal scores split the pot.
 */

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

export function categoryOf(score: number): Category {
  return CATEGORIES[score >> 20]!;
}

/** The rank topping a five-in-a-row in `ranks` (a bit per rank), or -1. The wheel is five-high. */
function straightTop(ranks: number): number {
  const withLowAce = (ranks << 1) | ((ranks >> ACE) & 1);
  for (let top = ACE + 1; top >= 4; top--) {
    const run = 0x1f << (top - 4);
    if ((withLowAce & run) === run) return top - 1;
  }
  return -1;
}

/** Packs a category and up to five ranks, most important first, into one score. */
function score(category: number, ranks: readonly number[]): number {
  let value = 0;
  for (let i = 0; i < 5; i++) value = value * 16 + (ranks[i] ?? 0);
  return (category << 20) | value;
}

/** The `count` highest ranks in `ranks` (a bit per rank), leaving out `skip`. */
function highest(ranks: number, count: number, skip: readonly number[] = []): number[] {
  const out: number[] = [];
  for (let r = ACE; r >= 0 && out.length < count; r--) {
    if ((ranks >> r) & 1 && !skip.includes(r)) out.push(r);
  }
  return out;
}

export function evaluate(cards: readonly number[]): number {
  const counts = new Array<number>(13).fill(0);
  const bySuit = [0, 0, 0, 0];
  let ranks = 0;
  for (const card of cards) {
    const rank = card % 13;
    counts[rank]!++;
    bySuit[Math.floor(card / 13)]! |= 1 << rank;
    ranks |= 1 << rank;
  }

  for (const suited of bySuit) {
    if (popCount(suited) < 5) continue;
    const top = straightTop(suited);
    if (top >= 0) return score(8, [top]);
    return score(5, highest(suited, 5));
  }

  const quads: number[] = [];
  const trips: number[] = [];
  const pairs: number[] = [];
  for (let r = ACE; r >= 0; r--) {
    if (counts[r] === 4) quads.push(r);
    else if (counts[r] === 3) trips.push(r);
    else if (counts[r] === 2) pairs.push(r);
  }

  if (quads.length) return score(7, [quads[0]!, ...highest(ranks, 1, quads)]);
  if (trips.length && trips.length + pairs.length >= 2) {
    // A second set of three counts as the pair, when it beats the best pair.
    const pair = Math.max(trips[1] ?? -1, pairs[0] ?? -1);
    return score(6, [trips[0]!, pair]);
  }
  const top = straightTop(ranks);
  if (top >= 0) return score(4, [top]);
  if (trips.length) return score(3, [trips[0]!, ...highest(ranks, 2, trips)]);
  if (pairs.length >= 2) {
    const two = pairs.slice(0, 2);
    return score(2, [...two, ...highest(ranks, 1, two)]);
  }
  if (pairs.length) return score(1, [pairs[0]!, ...highest(ranks, 3, pairs)]);
  return score(0, highest(ranks, 5));
}

function popCount(bits: number): number {
  let n = 0;
  for (let b = bits; b; b &= b - 1) n++;
  return n;
}
