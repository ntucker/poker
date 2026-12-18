import { describe, expect, it } from '@jest/globals';

import type { Move } from '../table/hand';
import type { Table } from '../table/table';
import { play } from '../testing/play';
import { rowDrawBet, spotOf } from './spot';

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

  it('has no answer yet for betting first', () => {
    expect(spotOf(play(two, CALL, CALL, CALL), two, undefined)).toEqual({
      kind: 'noAdvice',
      why: 'betFirst',
    });
  });

  it('bounds the price by the flop bet’s size', () => {
    const facing = (size: 'small' | 'big') =>
      spotOf(play(two, CALL, CALL, bet(size)), two, undefined);
    expect(facing('small')).toEqual({
      kind: 'drawBet',
      bet: { pots: { low: 3 }, behind: false, cards: 'either' },
    });
    expect(facing('big')).toEqual({
      kind: 'drawBet',
      bet: { pots: { low: 1, high: 3 }, behind: false, cards: 'either' },
    });
    // Three-way, seat 2 calls seat 1's small bet before the player: one more call in the pot.
    const called = play(three, CALL, CALL, CALL, bet('small'), CALL);
    expect(spotOf(called, three, undefined)).toEqual({
      kind: 'drawBet',
      bet: { pots: { low: 4 }, behind: false, cards: 'either' },
    });
  });

  it('leaves the price open after an all-in bet or a raise', () => {
    const facing = (...moves: Move[]) => spotOf(play(two, CALL, CALL, ...moves), two, undefined);
    expect(facing(bet('allIn'))).toMatchObject({ bet: { pots: undefined } });
    expect(facing(bet('small'), { kind: 'raise' }, { kind: 'raise' })).toMatchObject({
      bet: { pots: undefined },
    });
  });

  it('says when a seat with chips acts after the player, who can raise the call', () => {
    // Seat 1 checks and seat 2 bets: seat 1 still owes after the player calls.
    const behind = play(three, CALL, CALL, CALL, CALL, bet('small'));
    expect(spotOf(behind, three, undefined)).toMatchObject({ bet: { behind: true } });
  });

  it('prices both cards on a heads-up flop all-in, and one card on the turn', () => {
    expect(spotOf(play(two, CALL, CALL, bet('allIn')), two, undefined)).toEqual({
      kind: 'drawBet',
      bet: { pots: undefined, behind: false, cards: 2 },
    });
    expect(spotOf(play(two, CALL, CALL, CALL, CALL, bet('small')), two, undefined)).toEqual({
      kind: 'drawBet',
      bet: { pots: { low: 3 }, behind: false, cards: 1 },
    });
  });

  it('has no flop answer with an all-in seat and two or more others still in', () => {
    // Seat 1 calls all-in short before the flop; seat 2 bets into the player on the flop.
    const short = play(three, CALL, { kind: 'call', allIn: true }, CALL, bet('small'));
    expect(spotOf(short, three, undefined)).toEqual({ kind: 'noAdvice', why: 'sidePot' });
  });

  it('names what a street picked from the row can’t know', () => {
    expect(rowDrawBet('flop')).toEqual({ behind: true, cards: 'either' });
    expect(rowDrawBet('turn')).toEqual({ behind: true, cards: 1 });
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
