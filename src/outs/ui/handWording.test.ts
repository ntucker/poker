import { describe, expect, it } from '@jest/globals';

import { decideDraw, neededOn } from '../decide';
import { callsFrom, handWording, multipleText } from './handWording';

describe('handWording', () => {
  it('names the pot where the answer changes, in tenths', () => {
    const decision = decideDraw({ outs: 12, multiple: 3 });
    const [pot] = decision.factors;
    expect(handWording(47).flip(pot!, pot!.flips[0]!)).toBe(
      'Fold when the pot is 2.9× your call or less',
    );
    const folded = decideDraw({ outs: 9, multiple: 3 }).factors[0]!;
    expect(handWording(47).flip(folded, folded.flips[0]!)).toBe(
      'Call when the pot is 4.3× your call or more',
    );
  });

  it('rounds the break-even up, so the words never call where the rule folds', () => {
    expect(callsFrom(neededOn(12, 47))).toBe(3); // exact 2.917
    expect(callsFrom(neededOn(9, 46))).toBe(4.2); // exact 4.11
    expect(callsFrom(3)).toBe(3);
    expect(multipleText(3)).toBe('3');
    expect(multipleText(4.2)).toBe('4.2');
  });
});
