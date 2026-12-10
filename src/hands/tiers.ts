import { CHART, handName, type Hand } from './cards';
import { playability } from './math/playability';
import { SIMULATED_DEALS, winRate } from './math/winRate';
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
 * after it, by table size: fewer opponents, more hands worth playing. Each
 * cut lands within CUTOFF_SLACK of these. Retune here; the simulation
 * (math/win-share.json) stays as it is.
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

/** How much the weighted playability scales a hand's win rate. */
function scale(hand: Hand, { players, playabilityWeight }: TierOptions): number {
  return players * (1 + playabilityWeight * playability(hand));
}

/** Two-card deals that make the hand: 6 for a pair, 4 suited, 12 offsuit. */
function dealsOf(hand: Hand): number {
  if (hand.high === hand.low) return 6;
  return hand.suited ? 4 : 12;
}

/** How far a cutoff may move from its target share of deals to find a clear gap. */
export const CUTOFF_SLACK = 0.01;

/** A hand placed in the ranking: its name, how many deals make it, and its strength. */
export interface Ranked {
  readonly name: string;
  readonly deals: number;
  readonly strength: number;
  /** The strength's standard error from sampling: a new seed moves it about this much. */
  readonly error: number;
}

/**
 * Where to cut a ranking (strongest first) near `target`, a share of all
 * deals: within CUTOFF_SLACK of it, at the gap widest against the two hands'
 * sampling error. Hands either side of a narrow gap are too close for the
 * simulation to order, so cutting there would make their tiers an accident
 * of the random seed.
 */
export function cutAt(ranked: readonly Ranked[], target: number): number {
  let best = -1;
  let widest = -Infinity;
  let dealt = 0;
  for (let i = 1; i < ranked.length; i++) {
    dealt += ranked[i - 1]!.deals;
    if (Math.abs(dealt / 1326 - target) > CUTOFF_SLACK) continue;
    const [above, below] = [ranked[i - 1]!, ranked[i]!];
    const gap = (above.strength - below.strength) / (above.error + below.error);
    if (gap > widest) {
      widest = gap;
      best = i;
    }
  }
  return best;
}

/** Every hand ranked by strength for some options, strongest first. */
export function rankHands(options: TierOptions): Ranked[] {
  return CHART.flat()
    .map((hand) => {
      const rate = winRate(hand, options.players);
      const k = scale(hand, options);
      return {
        name: handName(hand),
        deals: dealsOf(hand),
        strength: rate * k,
        error: Math.sqrt((rate * (1 - rate)) / SIMULATED_DEALS) * k,
      };
    })
    .sort((a, b) => b.strength - a.strength);
}

/** Every hand's tier for some options: Play down to the first cut, Mid to the second. */
function tierTable(options: TierOptions): ReadonlyMap<string, Tier> {
  const [play, mid] = TIER_SHARES[options.players];
  const ranked = rankHands(options);
  const playEnd = cutAt(ranked, play);
  const midEnd = cutAt(ranked, play + mid);
  return new Map(
    ranked.map(({ name }, i) => [name, i < playEnd ? 'play' : i < midEnd ? 'mid' : 'junk']),
  );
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
