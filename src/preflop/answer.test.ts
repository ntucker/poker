import { describe, expect, it } from '@jest/globals';

import { NO_TRAITS, type JudgedTable } from '../opponents/traits';
import { NEW_HAND } from '../table/hand';
import { play } from '../testing/play';
import { PARAMS_AFTER_WALK, preflopAnswer } from './answer';
import { handFromCode } from './rules';

const QJs = handFromCode('QJs');
const QQ = handFromCode('QQ');
const button: JudgedTable = { players: 9, dealer: 0, traits: NO_TRAITS }; // seats 3 to 8 act before the player

describe('the table screen’s answer', () => {
  it('comes from the one tap until a seat is entered, then from the walk', () => {
    const tap = { before: 'raise', size: 'big' };
    const tapped = preflopAnswer(tap, QJs, { ...button, hand: NEW_HAND })!;
    expect(tapped.input.situation).toMatchObject({ kind: 'raise', size: 'big' });
    expect(tapped.saveFor(tapped.input).params).toMatchObject({ before: 'raise', size: 'big' });

    const hand = play(button, { kind: 'call' });
    const walked = preflopAnswer(tap, QJs, { ...button, hand })!;
    expect(walked.input.situation).toEqual({ kind: 'callers', heroIn: 'nothing', count: 1 });
    expect(walked.saveFor({ ...walked.input, stack: 'short' })).toEqual({
      params: { stack: 'short' },
      traits: undefined,
    });
  });

  it('with nothing set, answers as if the seats before the player fold', () => {
    const answer = preflopAnswer({}, QJs, { ...button, hand: NEW_HAND });
    expect(answer?.input.situation).toEqual({ kind: 'unopened', heroIn: 'nothing' });
    expect(preflopAnswer({}, undefined, { ...button, hand: NEW_HAND })).toBeUndefined();
  });
});

describe('the raiser’s habit', () => {
  const raised = play(button, { kind: 'raise', size: 'small' });

  it('comes from the raiser’s seat in the walk, and a tap on its line saves it there', () => {
    const judged = { ...button, traits: { 3: { raises: 'rarely' as const } }, hand: raised };
    const answer = preflopAnswer({}, QQ, judged)!;
    expect(answer.input.raises).toBe('rarely');
    expect(answer.decision.verdict.action).toBe('call');
    const flip = answer.decision.factors.find((f) => f.factor.id === 'raises')!.flips[0]!;
    expect(answer.saveFor(flip.input)).toEqual({
      params: { stack: undefined },
      traits: { seat: 3, traits: { raises: 'sometimes' } },
    });
  });

  it('after a one-tap raise, asks which seat raised only when the habit changes the answer', () => {
    const tapped = (cards = QQ, raiser?: string) =>
      preflopAnswer({ before: 'raise', raiser }, cards, { ...button, hand: NEW_HAND })!;
    expect(tapped().whichSeat).toEqual({ seats: [3, 4, 5, 6, 7, 8], chosen: undefined });
    // 72 offsuit folds to any raise, whoever made it.
    expect(tapped(handFromCode('72o')).whichSeat).toBeUndefined();
    expect(tapped(QQ, '5').whichSeat).toMatchObject({ chosen: 5 });
    expect(tapped(handFromCode('72o'), '5').whichSeat).toBeUndefined();
    expect(
      preflopAnswer({ before: 'callers' }, QQ, { ...button, hand: NEW_HAND })!.whichSeat,
    ).toBeUndefined();
  });

  it('is not saved from a one-tap raise until the seat is known', () => {
    const answer = preflopAnswer({ before: 'raise' }, QQ, { ...button, hand: NEW_HAND })!;
    const raises = answer.decision.factors.find((f) => f.factor.id === 'raises')!;
    expect(answer.canFlip(raises)).toBe(false);
  });
});

describe('the params after a seat is entered', () => {
  it('clear the tap and leave the stacks', () => {
    expect(PARAMS_AFTER_WALK).toStrictEqual({
      before: undefined,
      callers: undefined,
      size: undefined,
      raiser: undefined,
    });
  });
});
