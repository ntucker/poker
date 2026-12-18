import { describe, expect, it } from '@jest/globals';

import { flipOf } from '../../decision/decision';
import { dealOf, parseCards } from '../../hands/exactCards';
import { outsOf, winningSteps, type OutGroup } from '../count';
import { decideDraw } from '../decide';
import { bothCardsWords, conditionWords, groupsWords, handWording } from './handWording';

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
      result.flips.map((flip) => flipOf(wording, result, flip)),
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
});

describe('conditionWords', () => {
  it('joins what the answer assumes into one clause', () => {
    expect(conditionWords({ cardsWin: true })).toBe('If these cards win');
    expect(conditionWords({ improve: true, cardsWin: true })).toBe(
      'If you need to improve, and these cards win',
    );
    expect(conditionWords({ improve: true, cardsWin: true, behind: true }, 'if')).toBe(
      'if you need to improve, these cards win, and no one behind you raises',
    );
    expect(conditionWords({})).toBeUndefined();
  });
});

describe('bothCardsWords', () => {
  it('names the pot that pays when the call sees both cards, and when it does', () => {
    expect(bothCardsWords(1.5)).toBe(
      'Call when the pot is 1.5× your call or more if you see both cards: your call is all-in, ' +
        'or no one else can bet again',
    );
  });
});
