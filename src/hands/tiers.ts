import { CHART, dealsOf, handName, TOTAL_DEALS, type Hand } from './cards';
import { playability } from './math/playability';
import { winRate, winRateError } from './math/winRate';
import type { PlayerCount } from '../players/players';

/** Play: raise. Mid: depends on the situation. Junk: fold. */
export const TIERS = ['play', 'mid', 'junk'] as const;
export type Tier = (typeof TIERS)[number];

/** What a tier depends on besides the hand: the table, and how the player weighs the math. */
export interface TierOptions {
  readonly players: PlayerCount;
  /** How much playability counts next to win rate, from 0 (not at all) to 2. */
  readonly playabilityWeight: number;
}

/** Playability counts in full until the player says otherwise. */
export const DEFAULT_PLAYABILITY_WEIGHT = 1;

export function isPlayabilityWeight(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 2;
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

/** How far a cutoff may move from its target share of deals to find a clear gap. */
export const CUTOFF_SLACK = 0.01;

/** A hand placed in the ranking, with the sampling error of its strength. */
export interface Ranked {
  readonly name: string;
  readonly deals: number;
  readonly strength: number;
  readonly error: number;
}

/** How many standard errors of their difference separate two ranked hands. */
export function separation(above: Ranked, below: Ranked): number {
  return (above.strength - below.strength) / Math.hypot(above.error, below.error);
}

/** Every hand ranked by win rate raised by its weighted playability, strongest first. */
function rankHands({ players, playabilityWeight }: TierOptions): Ranked[] {
  return CHART.flat()
    .map((hand) => {
      const credit = 1 + playabilityWeight * playability(hand);
      return {
        name: handName(hand),
        deals: dealsOf(hand),
        strength: winRate(hand, players) * credit,
        error: winRateError(hand, players) * credit,
      };
    })
    .sort((a, b) => b.strength - a.strength);
}

/**
 * Where to cut a ranking near `target`, a share of all deals: within
 * CUTOFF_SLACK of it, where the hands either side are most clearly apart.
 * Cutting between hands closer than the simulation can measure would make
 * their tiers an accident of the random seed.
 */
function cutAt(ranked: readonly Ranked[], target: number): number {
  let best = -1;
  let widest = -Infinity;
  let dealt = 0;
  for (let i = 1; i < ranked.length; i++) {
    dealt += ranked[i - 1]!.deals;
    if (Math.abs(dealt / TOTAL_DEALS - target) > CUTOFF_SLACK) continue;
    const apart = separation(ranked[i - 1]!, ranked[i]!);
    if (apart > widest) {
      widest = apart;
      best = i;
    }
  }
  return best;
}

/** The ranking and where it is cut: Play above `playEnd`, Mid above `midEnd`, Junk below. */
export function tierCuts(options: TierOptions) {
  const [play, mid] = TIER_SHARES[options.players];
  const ranked = rankHands(options);
  return { ranked, playEnd: cutAt(ranked, play), midEnd: cutAt(ranked, play + mid) };
}

function tierTable(options: TierOptions): ReadonlyMap<string, Tier> {
  const { ranked, playEnd, midEnd } = tierCuts(options);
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
