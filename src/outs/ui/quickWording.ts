import type { Wording } from '../../decision/decision';
import { ACTION_LABEL } from '../../decision/ui/actionLabel';
import { POT_MEANS, potRowWords } from '../../price/ui/words';
import type { DrawFactId, DrawInput, PotFactors } from '../decide';
import { shownMultiple } from '../draws';

/**
 * Quick pick's words. It knows no price, so it states the pot multiple to look for, rounded
 * and read as an estimate; the exact thresholds sit behind the info button.
 */
export const quickWording: Wording<DrawInput, PotFactors, DrawFactId> = {
  verdict(decision) {
    return ACTION_LABEL[decision.verdict.action];
  },
  factors: {
    potMultiple: {
      row: (result) => potRowWords(result.value),
      flip: (_result, flip) =>
        `when the pot is about ${shownMultiple(flip.input.outs)}× your call or more`,
    },
  },
  detail(decision) {
    const { flopNeeded, turnNeeded } = decision.detail;
    return (
      `Breaks even at ${flopNeeded.toFixed(2)}× on the flop and ${turnNeeded.toFixed(2)}× on the ` +
      `turn, for the next card only. ${POT_MEANS}`
    );
  },
};
