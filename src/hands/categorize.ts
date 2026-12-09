import { bandOf, type PlayerCount } from '../players/players';
import { CHART, handName, type Hand } from './cards';
import { HAND_KINDS, type HandKind, type Tier } from './tiers';

export interface Verdict {
  readonly tier: Tier;
  readonly kind: HandKind;
}

/** Each of the 169 hands' kind, by name, worked out once. */
const KIND_BY_HAND = new Map(
  CHART.flat().map((hand) => [handName(hand), HAND_KINDS.find((kind) => kind.matches(hand))!]),
);

/** The strongest hand of each kind, by kind: what the kind means, as "A9o". */
const EXAMPLE_BY_KIND = new Map<string, string>();
for (const [name, kind] of KIND_BY_HAND) {
  if (!EXAMPLE_BY_KIND.has(kind.id)) EXAMPLE_BY_KIND.set(kind.id, name);
}

/** The kind a starting hand belongs to; every hand has exactly one. */
export function kindOf(hand: Hand): HandKind {
  return KIND_BY_HAND.get(handName(hand))!;
}

/** Play, Mid or Junk for a starting hand at a table of this many players. */
export function categorize(hand: Hand, players: PlayerCount): Verdict {
  const kind = kindOf(hand);
  return { tier: kind.tier[bandOf(players)], kind };
}

/** A typical hand of a kind, its strongest: "A9o". */
export function exampleOf(kindId: string): string | undefined {
  return EXAMPLE_BY_KIND.get(kindId);
}
