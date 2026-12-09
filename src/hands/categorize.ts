import { bandOf, type PlayerCount } from '../players/players';
import { CHART, handName, type Hand } from './cards';
import { HAND_KINDS, type HandKind, type Tier } from './tiers';

export interface Verdict {
  readonly tier: Tier;
  readonly kind: HandKind;
}

/** The kind a starting hand belongs to; every hand has exactly one. */
export function kindOf(hand: Hand): HandKind {
  return HAND_KINDS.find((kind) => kind.matches(hand))!;
}

/** Play, Mid or Junk for a starting hand at a table of this many players. */
export function categorize(hand: Hand, players: PlayerCount): Verdict {
  const kind = kindOf(hand);
  return { tier: kind.tier[bandOf(players)], kind };
}

/** A typical hand of a kind, its strongest, for showing what the kind means: "A9o". */
export function exampleOf(kindId: string): string | undefined {
  const hand = CHART.flat().find((h) => kindOf(h).id === kindId);
  return hand && handName(hand);
}
