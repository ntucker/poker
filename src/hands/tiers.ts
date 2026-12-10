import { CHART, handName, type Hand } from './cards';
import { playability } from './math/playability';
import { winRate } from './math/winRate';
import type { PlayerCount } from '../players/players';

/** Play: raise. Mid: depends on the situation. Junk: fold. */
export const TIERS = ['play', 'mid', 'junk'] as const;
export type Tier = (typeof TIERS)[number];

/** What a tier depends on besides the hand: the table, and how the player weighs the math. */
export interface TierOptions {
  readonly players: PlayerCount;
  /** How much playability counts next to win rate: 0 ignores it, 1 is the default. */
  readonly playabilityWeight: number;
}

/**
 * Of all two-card deals, the share that is Play and the share that is Mid
 * after it, by table size: fewer opponents, more hands worth playing. Retune
 * here; the simulation (math/win-share.json) stays as it is.
 */
export const TIER_SHARES = {
  2: [0.3, 0.2],
  3: [0.24, 0.18],
  4: [0.19, 0.18],
  5: [0.16, 0.17],
  6: [0.14, 0.16],
  7: [0.12, 0.14],
  8: [0.11, 0.13],
  9: [0.1, 0.12],
} as const satisfies Record<PlayerCount, readonly [play: number, mid: number]>;

/** Win rate as a multiple of even odds, raised by the weighted playability. */
function strength(hand: Hand, { players, playabilityWeight }: TierOptions): number {
  return winRate(hand, players) * players * (1 + playabilityWeight * playability(hand));
}

/** Two-card deals that make the hand: 6 for a pair, 4 suited, 12 offsuit. */
function dealsOf(hand: Hand): number {
  if (hand.high === hand.low) return 6;
  return hand.suited ? 4 : 12;
}

/** Every hand's tier for some options: strongest first, until each tier's share of deals is used. */
function tierTable(options: TierOptions): ReadonlyMap<string, Tier> {
  const [play, mid] = TIER_SHARES[options.players];
  const ranked = CHART.flat()
    .map((hand) => ({ hand, strength: strength(hand, options) }))
    .sort((a, b) => b.strength - a.strength);
  const tiers = new Map<string, Tier>();
  let dealt = 0;
  for (const { hand } of ranked) {
    const share = dealt / 1326;
    tiers.set(handName(hand), share < play ? 'play' : share < play + mid ? 'mid' : 'junk');
    dealt += dealsOf(hand);
  }
  return tiers;
}

/** Tier tables already ranked, since the chart asks for 169 hands at once. */
const tables = new Map<string, ReadonlyMap<string, Tier>>();

/** Play, Mid or Junk for a starting hand. */
export function tierOf(hand: Hand, options: TierOptions): Tier {
  const key = `${options.players} ${options.playabilityWeight}`;
  let table = tables.get(key);
  if (!table) {
    table = tierTable(options);
    tables.set(key, table);
  }
  return table.get(handName(hand))!;
}
