import { describe, expect, it } from '@jest/globals';

import { wordsFor } from '../../decision/decision';
import { dealOf, parseCards } from '../../hands/exactCards';
import { outsOf, winningSteps, type OutGroup } from '../count';
import { decideDraw } from '../decide';
import { groupsWords, handWording, multipleText } from './handWording';

/** The groups of outs for A♥9♥ on K♥7♥2♣: 9 for a flush, 3 for a pair. */
function aceNineGroups(): readonly OutGroup[] {
  const outs = outsOf(dealOf(parseCards('Ah9h'), parseCards('Kh7h2c'), [3])!);
  if (outs.kind !== 'drawing') throw new Error('A♥9♥ on K♥7♥2♣ is drawing');
  return outs.groups;
}

describe('handWording', () => {
  const groups = aceNineGroups();
  const wording = handWording(groups);
  const lines = (multiple: number) => {
    const decision = decideDraw({ outs: 12, multiple, winningSteps: winningSteps(groups) });
    return decision.factors.flatMap((result) =>
      result.flips.map((flip) => wordsFor(wording, result).flip(result, flip)),
    );
  };

  it('names the pot where the answer changes, in tenths', () => {
    expect(lines(3)[0]).toBe('Fold when the pot is 2.9× your call or less');
    expect(lines(2)[0]).toBe('Call when the pot is 3× your call or more');
  });

  it('says what to do when only the better outs win', () => {
    expect(groupsWords(groups)).toBe('9 for a flush, 3 for a pair');
    expect(lines(3)[1]).toBe('Fold if only the 9 for a flush win');
    expect(lines(5)).toHaveLength(1);
  });

  it('writes a price precisely enough to tell the two sides of a break-even apart', () => {
    // 12 outs on the flop break even at 2.917.
    expect([multipleText(2.91), multipleText(2.92), multipleText(3), multipleText(4.5)]).toEqual([
      '2.91',
      '2.92',
      '3',
      '4.5',
    ]);
  });
});
