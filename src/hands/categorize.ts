import type { PlayerCount } from '../players/players';
import { CHART, handName, type Hand } from './cards';
import { HAND_KINDS, type HandKind } from './kinds';
import { playability } from './math/playability';
import { winRate } from './math/winRate';
import { tierOf, type Tier, type TierOptions } from './tiers';

/** Everything the app says about one hand at one table size. */
export interface Verdict {
  readonly tier: Tier;
  readonly kind: HandKind;
  /** The table size it was worked out for. */
  readonly players: PlayerCount;
  /** The share of the pot the hand takes all-in; an even share is 1 / players. */
  readonly winRate: number;
  /** The extra its playability is worth, before the player's weighting. */
  readonly playability: number;
}

/** Each of the 169 hands' kind, by name, and each kind's first hand in chart order. */
const KIND_BY_HAND = new Map<string, HandKind>();
const EXAMPLE_BY_KIND = new Map<string, Hand>();
for (const hand of CHART.flat()) {
  const kind = HAND_KINDS.find((k) => k.matches(hand))!;
  KIND_BY_HAND.set(handName(hand), kind);
  if (!EXAMPLE_BY_KIND.has(kind.id)) EXAMPLE_BY_KIND.set(kind.id, hand);
}

/** The kind a starting hand belongs to; every hand has exactly one. */
export function kindOf(hand: Hand): HandKind {
  return KIND_BY_HAND.get(handName(hand))!;
}

/** Play, Mid or Junk for a starting hand, the numbers behind it, and why. */
export function categorize(hand: Hand, options: TierOptions): Verdict {
  return {
    tier: tierOf(hand, options),
    kind: kindOf(hand),
    players: options.players,
    winRate: winRate(hand, options.players),
    playability: playability(hand),
  };
}

/** A typical hand of a kind: its first in chart order, so the one with the highest cards. */
export function exampleOf(kindId: string): Hand | undefined {
  return EXAMPLE_BY_KIND.get(kindId);
}
