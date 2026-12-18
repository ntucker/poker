import type { Wording } from '../../decision/decision';
import { ACTION_LABEL } from '../../decision/ui/actionLabel';
import { POT_MEANS, potRowWords } from '../../price/ui/words';
import type { DrawFactorId, DrawInput } from '../decide';
import { shownMultiple } from '../draws';

/**
 * Quick pick's words. It knows no price, so it states the pot multiple to look for, rounded
 * and read as an estimate; the exact thresholds sit behind the info button.
 */
export const quickWording: Wording<DrawInput, DrawFactorId> = {
  verdict(decision) {
    return ACTION_LABEL[decision.verdict.action];
  },
  factor(result) {
    return potRowWords(result.value as number);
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
