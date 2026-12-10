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
 * The share of the pot `hand` takes when everyone sees all five board cards:
 * dealt against `players - 1` random hands, played `trials` times, with a
 * split pot counted as a share. It is all-in equity: no betting, no folding.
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

/**
 * A seeded random source (sfc32, 128 bits of state) for one stream named by
 * `key`, such as "AKs 9". Each hand and table size gets its own stream, so
 * cells don't share or repeat numbers and can run in any order.
 */
export function seededRandom(seed: number, key = ''): () => number {
  // cyrb128: spreads the seed and key over four 32-bit words.
  let h1 = 1779033703 ^ seed;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < key.length; i++) {
    const k = key.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  let a = (h1 ^ h2 ^ h3 ^ h4) >>> 0;
  let b = (h2 ^ h1) >>> 0;
  let c = (h3 ^ h1) >>> 0;
  let d = (h4 ^ h1) >>> 0;
  const next = () => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 15; i++) next();
  return next;
}
