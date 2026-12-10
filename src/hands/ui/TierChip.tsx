import { Chip } from '../../ui/Chip';
import type { Tier } from '../tiers';

export const TIER_LABEL: Record<Tier, string> = { play: 'Play', mid: 'Mid', junk: 'Junk' };

/** A tier as its chip: Play teal, Mid mauve, Junk navy. */
export function TierChip({ tier, size }: { tier: Tier; size: number }) {
  return <Chip color={tier} size={size} label={size >= 40 ? TIER_LABEL[tier] : undefined} />;
}
