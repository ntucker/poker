import { cardsOf, handIndex, type Hand } from '../cards';
import { HOLDINGS, HOLDINGS_OF_HAND } from '../holdings';
import { add, cardNumber, dealt, scoreOf, type Dealt } from './evaluate';

/**
 * The share of the pot `hand` takes when everyone sees all five board cards,
 * at tables of 2 up to `maxPlayers`: dealt against random hands `trials`
 * times, with a split pot counted as a share. It is all-in equity: no
 * betting, no folding. Entry i is for i + 2 players.
 *
 * Each deal has `maxPlayers - 1` opponents and serves every table size: the
 * table of n players is the hero and the first n - 1 of them. That is as fair
 * a deal for each size as dealing it alone, for a fifth of the work.
 */
export function winShares(
  hand: Hand,
  maxPlayers: number,
  trials: number,
  random: () => number,
): number[] {
  checkTrials(trials);
  // One of the hand's 4 to 12 deals: the high card in spades, the low card beside it.
  const [high, low] = cardsOf(hand);
  const mine = [cardNumber(high), cardNumber(low)] as const;
  const deck = Array.from({ length: 52 }, (_, i) => i).filter((c) => !mine.includes(c));
  const opponents = maxPlayers - 1;
  const needed = 5 + 2 * opponents;
  const board = dealt();
  const seat = dealt();
  const won = new Float64Array(opponents);
  for (let t = 0; t < trials; t++) {
    shuffleFront(deck, needed, deck.length, random);
    board.fill(0);
    for (let i = 0; i < 5; i++) add(board, deck[i]!);
    const me = scoreWith(seat, board, mine[0], mine[1]);
    // Walk the opponents in seat order; each prefix is one table size.
    let sharing = 1;
    for (let o = 0; o < opponents; o++) {
      const theirs = scoreWith(seat, board, deck[5 + 2 * o]!, deck[6 + 2 * o]!);
      if (theirs > me) break;
      if (theirs === me) sharing++;
      won[o]! += 1 / sharing;
    }
  }
  return Array.from(won, (w) => w / trials);
}

/** The score of two hole cards on a board, using `seat` as scratch space. */
function scoreWith(seat: Dealt, board: Dealt, a: number, b: number): number {
  seat.set(board);
  add(seat, a);
  add(seat, b);
  return scoreOf(seat);
}

/**
 * A seeded random source (sfc32, 128 bits of state) for one stream named by
 * `key`, such as "AKs". Each hand gets its own stream, so hands don't share
 * or repeat numbers and can run in any order.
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

/**
 * The share of the pot `hand` takes all-in heads-up against `against`, a split counted as half:
 * each trial deals one of each hand's holdings that share no card, then a board.
 */
export function simulateHeadsUp(
  hand: Hand,
  against: Hand,
  trials: number,
  random: () => number,
): number {
  checkTrials(trials);
  const mine = HOLDINGS_OF_HAND[handIndex(hand)]!;
  const theirs = HOLDINGS_OF_HAND[handIndex(against)]!;
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const deck = new Int8Array(52);
  const board = dealt();
  const seat = dealt();
  let won = 0;
  for (let t = 0; t < trials; t++) {
    const [a, b] = HOLDINGS[pick(mine)]!;
    let c: number, d: number;
    do [c, d] = HOLDINGS[pick(theirs)]!;
    while (c === a || c === b || d === a || d === b);
    // The 48 cards left, with five shuffled to the front.
    let left = 0;
    for (let card = 0; card < 52; card++) {
      if (card !== a && card !== b && card !== c && card !== d) deck[left++] = card;
    }
    shuffleFront(deck, 5, left, random);
    board.fill(0);
    for (let i = 0; i < 5; i++) add(board, deck[i]!);
    const me = scoreWith(seat, board, a, b);
    const them = scoreWith(seat, board, c, d);
    won += me > them ? 1 : me === them ? 0.5 : 0;
  }
  return won / trials;
}

/** Moves `count` cards drawn at random from the first `length` of `deck` to its front. */
function shuffleFront(
  deck: number[] | Int8Array,
  count: number,
  length: number,
  random: () => number,
) {
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(random() * (length - i));
    const card = deck[j]!;
    deck[j] = deck[i]!;
    deck[i] = card;
  }
}

function checkTrials(trials: number) {
  if (!Number.isInteger(trials) || trials < 1) {
    throw new RangeError(`trials must be a whole number above 0, not ${trials}`);
  }
}
