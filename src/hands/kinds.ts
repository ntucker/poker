import { rankValue, type Hand } from './cards';
import { flopSetChance } from './math/odds';

/**
 * A kind of starting hand: the hands it covers and what they are good for.
 * Kinds explain a verdict; the tier itself comes from the math (tiers.ts).
 * Kinds are checked in order and the first match wins, so a narrow kind comes
 * before a wider one it overlaps.
 */
export interface HandKind {
  readonly id: string;
  /** Short name, as a player would say it: "Low pair". */
  readonly label: string;
  /** One line on why the hand plays the way it does. */
  readonly reason: string;
  readonly matches: (hand: Hand) => boolean;
}

const v = rankValue;
const pair = (h: Hand) => h.high === h.low;
const gap = (h: Hand) => v(h.high) - v(h.low);
/** Two ranks from the list, in either order. */
const ranksIn = (h: Hand, names: readonly string[]) => names.includes(h.high + h.low);
const FACE_PAIRS = ['KJ', 'KT', 'QJ', 'QT', 'JT'];

/** Every starting hand belongs to the first kind that matches it. */
export const HAND_KINDS: readonly HandKind[] = [
  {
    id: 'big-pair',
    label: 'Big pair',
    reason: 'Ahead of every other starting hand but a bigger pair',
    matches: (h) => pair(h) && v(h.high) >= 10,
  },
  {
    id: 'middle-pair',
    label: 'Middle pair',
    reason: 'Often the best hand, until a higher card lands on the board',
    matches: (h) => pair(h) && v(h.high) >= 7,
  },
  {
    id: 'low-pair',
    label: 'Low pair',
    reason: `Wins big only when it flops three of a kind, ${Math.round(flopSetChance() * 100)}% of the time`,
    matches: pair,
  },
  {
    id: 'top-cards',
    label: 'Top cards',
    reason: 'Two of the highest cards: pairs them into a strong top pair',
    matches: (h) => ranksIn(h, ['AK', 'AQ', 'AJ', 'KQ']),
  },
  {
    id: 'suited-ace',
    label: 'Suited ace',
    reason: 'Makes the highest flush, and pairs the ace',
    matches: (h) => h.suited && h.high === 'A',
  },
  {
    id: 'suited-faces',
    label: 'Suited face cards',
    reason: 'High pairs, straights and flushes all within reach',
    matches: (h) => h.suited && ranksIn(h, FACE_PAIRS),
  },
  {
    id: 'face-cards',
    label: 'Face cards',
    reason: 'Pairs well, but loses to the same pair with a higher side card',
    matches: (h) => ranksIn(h, [...FACE_PAIRS, 'AT']),
  },
  {
    id: 'weak-ace',
    label: 'Weak ace',
    reason: 'Pairs the ace, then loses to any ace with a higher side card',
    matches: (h) => h.high === 'A',
  },
  {
    id: 'suited-connector',
    label: 'Suited connector',
    reason: 'Makes straights and flushes, but rarely',
    matches: (h) => h.suited && gap(h) === 1 && v(h.low) >= 4 && v(h.high) <= 10,
  },
  {
    id: 'suited-king',
    label: 'Suited king',
    reason: 'Some flushes, but a pair of kings with a weak side card',
    matches: (h) => h.suited && h.high === 'K',
  },
  {
    id: 'suited-queen',
    label: 'Suited queen',
    reason: 'Some flushes, but its pairs lose to higher ones',
    matches: (h) => h.suited && h.high === 'Q',
  },
  {
    id: 'suited-gapper',
    label: 'Suited one-gapper',
    reason: 'Straights need the one missing card in the middle',
    matches: (h) => h.suited && gap(h) === 2 && v(h.low) >= 4 && v(h.high) <= 11,
  },
  {
    id: 'weak-king',
    label: 'Weak king',
    reason: 'One high card and little else',
    matches: (h) => h.high === 'K',
  },
  {
    id: 'suited-low',
    label: 'Suited low cards',
    reason: 'Suited, but too low or too far apart to make strong hands',
    matches: (h) => h.suited,
  },
  {
    id: 'connector',
    label: 'Unsuited connector',
    reason: 'Straights only, and rarely: no flush to back it up',
    matches: (h) => gap(h) === 1,
  },
  {
    id: 'junk',
    label: 'Unconnected cards',
    reason: 'Rarely makes a hand that wins a big pot',
    matches: () => true,
  },
];
