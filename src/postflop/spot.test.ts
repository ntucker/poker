import { describe, expect, it } from '@jest/globals';

import type { Move } from '../table/hand';
import type { Table } from '../table/table';
import { play } from '../testing/play';
import { spotOf } from './spot';

const CALL: Move = { kind: 'call' };
const bet = (size: 'small' | 'big' | 'allIn'): Move => ({ kind: 'raise', size });
const two: Table = { players: 2, dealer: 0 }; // after the flop seat 1 acts first, the player last
const three: Table = { players: 3, dealer: 0 }; // after the flop 1, 2, then the player

/** Heads-up, checked to the river, then `moves` there. */
const onRiver = (...moves: Move[]) => play(two, CALL, CALL, CALL, CALL, CALL, CALL, ...moves);

describe('the player’s turn after the flop', () => {
  it('is no one’s before the flop or on another seat’s turn', () => {
    expect(spotOf(play(two), two, undefined)).toBeUndefined();
    expect(spotOf(play(two, CALL, CALL), two, undefined)).toBeUndefined(); // seat 1 opens the flop
  });

  it('has no answer yet for betting first, or for a bet on the flop or turn', () => {
    expect(spotOf(play(two, CALL, CALL, CALL), two, undefined)).toEqual({
      kind: 'noAdvice',
      why: 'betFirst',
    });
    expect(spotOf(play(two, CALL, CALL, bet('big')), two, undefined)).toMatchObject({
      why: 'flopOrTurnBet',
    });
  });

  it('answers a big river bet from the one other player, by seat', () => {
    expect(spotOf(onRiver(bet('big')), two, undefined)).toEqual({ kind: 'riverBet', bettor: 1 });
  });

  it('gives a small river bet and a raise no answer', () => {
    expect(spotOf(onRiver(bet('small')), two, undefined)).toMatchObject({ why: 'smallBet' });
    const raised = play(two, CALL, CALL, CALL, CALL, CALL, CALL, CALL, bet('big'), {
      kind: 'raise',
    });
    expect(spotOf(raised, two, undefined)).toMatchObject({ why: 'raise' });
  });

  it('asks whether an all-in river bet is over half the pot, and answers by what the player says', () => {
    const allIn = onRiver(bet('allIn'));
    expect(spotOf(allIn, two, undefined)).toEqual({ kind: 'askOverHalf', bettor: 1 });
    expect(spotOf(allIn, two, 'yes')).toEqual({ kind: 'riverBet', bettor: 1 });
    expect(spotOf(allIn, two, 'no')).toMatchObject({ why: 'smallBet' });
  });

  it('has no river answer with more than one other player in', () => {
    const checked = Array<Move>(9).fill(CALL); // three streets of three
    const hand = play(three, ...checked, bet('big'), CALL);
    expect(spotOf(hand, three, undefined)).toMatchObject({ why: 'morePlayers' });
  });
});
