import { rankValue, type Hand } from './cards';
import type { Band } from '../players/players';

/** Play: raise. Mid: depends on the situation. Junk: fold. */
export type Tier = 'play' | 'mid' | 'junk';

export const TIERS: readonly Tier[] = ['play', 'mid', 'junk'];

/**
 * A kind of starting hand: the hands it covers, the tier it has at each table
 * size, and why. Kinds are checked in order and the first match wins, so a
 * narrow kind comes before a wider one it overlaps.
 */
export interface HandKind {
  readonly id: string;
  /** Short name, as a player would say it: "Low pair". */
  readonly label: string;
  /** One line on why the hand plays the way it does. */
  readonly reason: string;
  readonly tier: Readonly<Record<Band, Tier>>;
  readonly matches: (hand: Hand) => boolean;
}

const t = (full: Tier, short: Tier, tiny: Tier) => ({ full, short, tiny });

const v = rankValue;
const pair = (h: Hand) => h.high === h.low;
const gap = (h: Hand) => v(h.high) - v(h.low);
/** Two ranks from the list, in either order. */
const ranksIn = (h: Hand, names: readonly string[]) => names.includes(h.high + h.low);
const FACE_PAIRS = ['KJ', 'KT', 'QJ', 'QT', 'JT'];

/**
 * The tier table. The full-table column is the approved definition; the short
 * and tiny columns move hands up as the table shrinks, because fewer opponents
 * means weaker hands win more often.
 */
export const HAND_KINDS: readonly HandKind[] = [
  {
    id: 'big-pair',
    label: 'Big pair',
    reason: 'Ahead of every other starting hand but a bigger pair',
    tier: t('play', 'play', 'play'),
    matches: (h) => pair(h) && v(h.high) >= 10,
  },
  {
    id: 'middle-pair',
    label: 'Middle pair',
    reason: 'Often the best hand, until a higher card lands on the board',
    tier: t('mid', 'play', 'play'),
    matches: (h) => pair(h) && v(h.high) >= 7,
  },
  {
    id: 'low-pair',
    label: 'Low pair',
    reason: 'Wins big only when it flops three of a kind, about 1 time in 8',
    tier: t('mid', 'mid', 'play'),
    matches: pair,
  },
  {
    id: 'top-cards',
    label: 'Top cards',
    reason: 'Two of the highest cards: pairs them into a strong top pair',
    tier: t('play', 'play', 'play'),
    matches: (h) => ranksIn(h, ['AK', 'AQ', 'AJ', 'KQ']),
  },
  {
    id: 'suited-ace',
    label: 'Suited ace',
    reason: 'Makes the highest flush, and pairs the ace',
    tier: t('play', 'play', 'play'),
    matches: (h) => h.suited && h.high === 'A',
  },
  {
    id: 'suited-faces',
    label: 'Suited face cards',
    reason: 'High pairs, straights and flushes all within reach',
    tier: t('mid', 'play', 'play'),
    matches: (h) => h.suited && ranksIn(h, FACE_PAIRS),
  },
  {
    id: 'face-cards',
    label: 'Face cards',
    reason: 'Pairs well, but loses to the same pair with a higher side card',
    tier: t('mid', 'mid', 'play'),
    matches: (h) => ranksIn(h, [...FACE_PAIRS, 'AT']),
  },
  {
    id: 'weak-ace',
    label: 'Weak ace',
    reason: 'Pairs the ace, then loses to any ace with a higher side card',
    tier: t('junk', 'mid', 'play'),
    matches: (h) => h.high === 'A',
  },
  {
    id: 'suited-connector',
    label: 'Suited connector',
    reason: 'Makes straights and flushes, but rarely',
    tier: t('mid', 'mid', 'mid'),
    matches: (h) => h.suited && gap(h) === 1 && v(h.low) >= 4 && v(h.high) <= 10,
  },
  {
    id: 'suited-king',
    label: 'Suited king',
    reason: 'Some flushes, but a pair of kings with a weak side card',
    tier: t('junk', 'mid', 'mid'),
    matches: (h) => h.suited && h.high === 'K',
  },
  {
    id: 'suited-queen',
    label: 'Suited queen',
    reason: 'Some flushes, but its pairs lose to higher ones',
    tier: t('junk', 'junk', 'mid'),
    matches: (h) => h.suited && h.high === 'Q',
  },
  {
    id: 'suited-gapper',
    label: 'Suited one-gapper',
    reason: 'Straights need the one missing card in the middle',
    tier: t('junk', 'junk', 'mid'),
    matches: (h) => h.suited && gap(h) === 2 && v(h.low) >= 4 && v(h.high) <= 11,
  },
  {
    id: 'weak-king',
    label: 'Weak king',
    reason: 'One high card and little else',
    tier: t('junk', 'junk', 'mid'),
    matches: (h) => h.high === 'K',
  },
  {
    id: 'suited-low',
    label: 'Suited low cards',
    reason: 'Suited, but too low or too far apart to make strong hands',
    tier: t('junk', 'junk', 'junk'),
    matches: (h) => h.suited,
  },
  {
    id: 'connector',
    label: 'Unsuited connector',
    reason: 'Straights only, and rarely: no flush to back it up',
    tier: t('junk', 'junk', 'junk'),
    matches: (h) => gap(h) === 1,
  },
  {
    id: 'junk',
    label: 'Unconnected cards',
    reason: 'Rarely makes a hand that wins a big pot',
    tier: t('junk', 'junk', 'junk'),
    matches: () => true,
  },
];
