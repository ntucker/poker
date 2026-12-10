import { rankValue, type Hand } from '../cards';
import { cardOf, evaluate } from './evaluate';

/** One of the hand's 4 to 12 deals: the high card in spades, the low card beside it. */
function cardsOf(hand: Hand): [number, number] {
  return [
    cardOf(rankValue(hand.high) - 2, 0),
    cardOf(rankValue(hand.low) - 2, hand.suited ? 0 : 1),
  ];
}

/**
 * The share of the pot `hand` wins when everyone sees all five board cards:
 * dealt against `players - 1` random hands, played `trials` times, with ties
 * splitting the pot. It is all-in equity: no betting, no folding.
 */
export function winShare(
  hand: Hand,
  players: number,
  trials: number,
  random: () => number,
): number {
  const mine = cardsOf(hand);
  const deck = Array.from({ length: 52 }, (_, i) => i).filter((c) => !mine.includes(c));
  const needed = 5 + 2 * (players - 1);
  const seven = [0, 0, 0, 0, 0, mine[0], mine[1]];
  let won = 0;
  for (let t = 0; t < trials; t++) {
    // Shuffle only the cards this deal needs to the front.
    for (let i = 0; i < needed; i++) {
      const j = i + Math.floor(random() * (deck.length - i));
      [deck[i], deck[j]] = [deck[j]!, deck[i]!];
    }
    for (let i = 0; i < 5; i++) seven[i] = deck[i]!;
    seven[5] = mine[0];
    seven[6] = mine[1];
    const me = evaluate(seven);
    let sharing = 1;
    let lost = false;
    for (let o = 0; o < players - 1 && !lost; o++) {
      seven[5] = deck[5 + 2 * o]!;
      seven[6] = deck[6 + 2 * o]!;
      const theirs = evaluate(seven);
      if (theirs > me) lost = true;
      else if (theirs === me) sharing++;
    }
    if (!lost) won += 1 / sharing;
  }
  return won / trials;
}

/** A seeded random source (mulberry32), so a run can be repeated exactly. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
