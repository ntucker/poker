import { describe, expect, it } from '@jest/globals';

import { NEW_HAND } from '../table/hand';
import type { Table } from '../table/table';
import { play } from '../testing/play';
import { paramsAfterWalk, preflopAnswer } from './answer';
import { handFromCode } from './rules';

const QJs = handFromCode('QJs');
const button: Table = { players: 9, dealer: 0 }; // seats 3 to 8 act before the player

describe('the table screen’s answer', () => {
  it('comes from the one tap until a seat is entered, then from the walk', () => {
    const tap = { before: 'raise', size: 'big' };
    const tapped = preflopAnswer(tap, QJs, { ...button, hand: NEW_HAND })!;
    expect(tapped.input.situation).toMatchObject({ kind: 'raise', size: 'big' });
    expect(tapped.paramsFor(tapped.input)).toMatchObject({ before: 'raise', size: 'big' });

    const hand = play(button, { kind: 'call' });
    const walked = preflopAnswer(tap, QJs, { ...button, hand })!;
    expect(walked.input.situation).toEqual({ kind: 'callers', heroIn: 'nothing', count: 1 });
    expect(walked.paramsFor({ ...walked.input, stack: 'short' })).toEqual({
      stack: 'short',
      raises: undefined,
    });
  });

  it('comes from the walk with no tap, as if the seats before the player fold', () => {
    const answer = preflopAnswer({}, QJs, { ...button, hand: NEW_HAND });
    expect(answer?.input.situation).toEqual({ kind: 'unopened', heroIn: 'nothing' });
    expect(preflopAnswer({}, undefined, { ...button, hand: NEW_HAND })).toBeUndefined();
  });
});

describe('the params after a seat is entered', () => {
  const params = { before: 'raise', size: 'big', stack: 'short', raises: 'aLot' };
  const raised = play(button, { kind: 'raise', size: 'small' });

  it('drop the tap and keep the stacks and, while the raiser stays, their habit', () => {
    const folded = play(button, { kind: 'raise', size: 'small' }, { kind: 'fold' });
    expect(paramsAfterWalk(params, raised, folded)).toEqual({
      before: undefined,
      callers: undefined,
      size: undefined,
      stack: 'short',
      raises: 'aLot',
    });
  });

  it('drop the raiser’s habit when another seat raises or the raise is taken back', () => {
    const reraised = play(button, { kind: 'raise', size: 'small' }, { kind: 'raise' });
    expect(paramsAfterWalk(params, raised, reraised).raises).toBeUndefined();
    expect(paramsAfterWalk(params, raised, NEW_HAND).raises).toBeUndefined();
  });
});
