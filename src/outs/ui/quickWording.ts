import type { Wording } from '../../decision/decision';
import { ACTION_LABEL } from '../../decision/ui/actionLabel';
import type { DrawFactorId, DrawInput } from '../decide';
import { shownMultiple } from '../draws';

/** What "the pot" means in every outs answer. */
export const POT_MEANS =
  'The pot is everything you can win: the middle plus every bet this round, before your call. ' +
  'Players still to act after you are not counted.';

/**
 * Quick pick's words. It knows no price, so it states the pot multiple to look for, rounded
 * and read as an estimate; the exact thresholds sit behind the info button.
 */
export const quickWording: Wording<DrawInput, DrawFactorId> = {
  verdict(decision) {
    return ACTION_LABEL[decision.verdict.action];
  },
  factor(result) {
    return `Pot ${String(result.value)}× your call`;
  },
  flip(_result, flip) {
    return `when the pot is about ${shownMultiple(flip.input.outs)}× your call or more`;
  },
  detail(decision) {
    const exact = (id: string) =>
      decision.detail.find((fact) => fact.id === id)?.value.toFixed(2) ?? '';
    return (
      `Breaks even at ${exact('flopNeeded')}× on the flop and ${exact('turnNeeded')}× on the ` +
      `turn, for the next card only. ${POT_MEANS}`
    );
  },
};
