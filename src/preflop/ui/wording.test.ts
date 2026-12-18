import { describe, expect, it } from '@jest/globals';

import { wordsFor } from '../../decision/decision';
import { decidePreflop, type PreflopInput } from '../decide';
import { handFromCode } from '../rules';
import { preflopWording } from './wording';

function lines(input: PreflopInput) {
  const decision = decidePreflop(input);
  const wording = preflopWording(input);
  return {
    verdict: wording.verdict(decision),
    rows: decision.factors.map((result) => [
      wordsFor(wording, result).row(result),
      ...result.flips.map((flip) => wordsFor(wording, result).flip(result, flip)),
    ]),
  };
}

describe('pre-flop words', () => {
  it('give the open size in blinds and where more players behind fold it', () => {
    expect(
      lines({
        hand: handFromCode('QJs'),
        players: 9,
        situation: { kind: 'unopened', heroIn: 'nothing' },
        seatsBehind: 3,
      }),
    ).toEqual({
      verdict: 'Raise to 4',
      rows: [['3 players behind you', 'With 5 or more players behind: fold']],
    });
  });

  it('mark what a one-tap raise assumed, and name the line that folds a low pair', () => {
    expect(
      lines({
        hand: handFromCode('55'),
        players: 9,
        situation: { kind: 'raise', heroIn: 'nothing' },
        seatsBehind: 4,
      }),
    ).toEqual({
      verdict: 'Call',
      rows: [
        ['Assumed: the raise is 5 blinds or less', 'If the raise is over 5 blinds: fold'],
        [
          'Assumed: you and the raiser each have 80 blinds or more',
          'If you or the raiser have under 80 blinds: fold',
        ],
        ['Assumed: the raiser raises sometimes'],
        ['Assumed: nobody called the raise'],
      ],
    });
  });

  it('name the raiser by seat once it is known, and the habit that changes the answer', () => {
    const facing = lines({
      hand: handFromCode('QQ'),
      players: 9,
      situation: { kind: 'raise', heroIn: 'nothing', size: 'small', raiser: 3 },
      seatsBehind: 4,
      raises: 'rarely',
    });
    expect(facing.verdict).toBe('Call');
    expect(facing.rows).toContainEqual([
      'Seat 4 rarely raises',
      'If seat 4 raises sometimes: raise to 3× theirs',
    ]);
  });

  it('size a raise over a raise as a multiple of theirs', () => {
    expect(
      lines({
        hand: handFromCode('AA'),
        players: 9,
        situation: { kind: 'raise', heroIn: 'nothing', callers: 1, size: 'big' },
        seatsBehind: 4,
      }).verdict,
    ).toBe('Raise to 4× theirs');
  });
});
