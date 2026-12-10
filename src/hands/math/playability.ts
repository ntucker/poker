import { rankValue, type Hand } from '../cards';

/**
 * Credit for hands that win big pots when they hit, which an all-in win rate
 * undercounts: a pair that flops three of a kind, a suited hand that makes a
 * flush, suited cards close enough for straights too.
 */
export const PLAYABILITY_CREDIT = { pair: 0.15, suited: 0.05, suitedConnected: 0.05 } as const;

/** A hand's playability: the extra share of its win rate it is worth, 0 to 0.15. */
export function playability(hand: Hand): number {
  const gap = rankValue(hand.high) - rankValue(hand.low);
  if (gap === 0) return PLAYABILITY_CREDIT.pair;
  if (!hand.suited) return 0;
  return PLAYABILITY_CREDIT.suited + (gap <= 2 ? PLAYABILITY_CREDIT.suitedConnected : 0);
}
