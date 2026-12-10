import { CHART, handName, type Hand } from './cards';
import { HAND_KINDS, type HandKind } from './kinds';
import { playability } from './math/playability';
import { winRate } from './math/winRate';
import { tierOf, type Tier, type TierOptions } from './tiers';

/** Everything the app says about one hand at one table size. */
export interface Verdict {
  readonly tier: Tier;
  readonly kind: HandKind;
  /** The share of the pot the hand wins all-in; even odds are 1 / players. */
  readonly winRate: number;
  /** The extra its playability is worth, before the player's weighting. */
  readonly playability: number;
}

/** Each of the 169 hands' kind, by name, worked out once. */
const KIND_BY_HAND = new Map(
  CHART.flat().map((hand) => [handName(hand), HAND_KINDS.find((kind) => kind.matches(hand))!]),
);

/** Each kind's first hand in chart order, by kind id: what the kind means, as A9o. */
const EXAMPLE_BY_KIND = new Map<string, Hand>();
for (const hand of CHART.flat()) {
  const { id } = KIND_BY_HAND.get(handName(hand))!;
  if (!EXAMPLE_BY_KIND.has(id)) EXAMPLE_BY_KIND.set(id, hand);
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
    winRate: winRate(hand, options.players),
    playability: playability(hand),
  };
}

/** A typical hand of a kind: its first in chart order, so the one with the highest cards. */
export function exampleOf(kindId: string): Hand | undefined {
  return EXAMPLE_BY_KIND.get(kindId);
}
