import { describe, expect, it } from '@jest/globals';

import {
  act,
  canCheck,
  checkSeat,
  handFrom,
  latestActions,
  NEW_HAND,
  nextToAct,
  restFold,
  seatsIn,
  undo,
  type Move,
} from './hand';
import { blindsOf } from './order';
import type { Table } from './table';
import { play } from '../testing/play';

const FOLD: Move = { kind: 'fold' };
const CALL: Move = { kind: 'call' };
const RAISE: Move = { kind: 'raise', size: 'small' };

/** The seats that acted, in order. */
const seats = (hand: typeof NEW_HAND) => hand.stages.preflop.map((a) => a.seat);

describe('a hand before the flop', () => {
  const nine: Table = { players: 9, dealer: 0 };

  it('goes round once when everyone calls, and the big blind checks last', () => {
    const hand = play(nine, ...Array<Move>(9).fill(CALL));
    expect(seats(hand)).toEqual([3, 4, 5, 6, 7, 8, 0, 1, 2]);
    expect(nextToAct(hand, nine)).toBeUndefined();
  });

  it('gives every seat still in another turn after a raise', () => {
    const hand = play(nine, CALL, RAISE, ...Array<Move>(7).fill(FOLD));
    expect(seats(hand)).toEqual([3, 4, 5, 6, 7, 8, 0, 1, 2]);
    expect(nextToAct(hand, nine)).toBe(3); // the caller faces the raise
    const done = act(hand, nine, CALL);
    expect(nextToAct(done, nine)).toBeUndefined();
    expect(seatsIn(done, nine)).toEqual([3, 4]);
  });

  it('ends when one seat is left', () => {
    const hand = play(nine, ...Array<Move>(8).fill(FOLD));
    expect(nextToAct(hand, nine)).toBeUndefined();
    expect(seatsIn(hand, nine)).toEqual([2]);
  });

  it('skips a seat that is all in', () => {
    const three: Table = { players: 3, dealer: 0 };
    const hand = play(three, { kind: 'raise', size: 'allIn' }, CALL, RAISE);
    // Seat 0 is all in; seat 1 called and faces seat 2's raise.
    expect(nextToAct(hand, three)).toBe(1);
    expect(nextToAct(act(hand, three, CALL), three)).toBeUndefined();
  });

  it('heads-up, the dealer acts first and the big blind can raise a limp', () => {
    const two: Table = { players: 2, dealer: 1 };
    const hand = play(two, CALL);
    expect(seats(hand)).toEqual([1]);
    expect(nextToAct(hand, two)).toBe(0);
    expect(nextToAct(act(hand, two, RAISE), two)).toBe(1);
  });

  it('ignores a turn once the round is over', () => {
    const hand = play({ players: 2, dealer: 0 }, CALL, CALL);
    expect(act(hand, { players: 2, dealer: 0 }, CALL)).toBe(hand);
  });

  it('undoes the last action', () => {
    const hand = play(nine, CALL, RAISE);
    expect(undo(hand)).toEqual(play(nine, CALL));
    expect(undo(NEW_HAND)).toEqual(NEW_HAND);
  });

  it('folds the rest up to the player', () => {
    const hand = restFold(play(nine, CALL), nine);
    expect(hand.stages.preflop.map((a) => a.kind)).toEqual(['call', ...Array(5).fill('fold')]);
    expect(nextToAct(hand, nine)).toBe(0);
    // Already the player's turn: nothing to fold.
    expect(restFold(hand, nine)).toBe(hand);
  });

  it('folds the rest to the end of the round once the player has acted', () => {
    const table: Table = { players: 9, dealer: 6 }; // the player acts first
    const hand = restFold(play(table, RAISE), table);
    expect(seatsIn(hand, table)).toEqual([0]);
    expect(nextToAct(hand, table)).toBeUndefined();
  });

  it('makes the big blind’s call a check only while nobody has raised', () => {
    const big = blindsOf(nine).big;
    expect(checkSeat(play(nine, CALL), nine)).toBe(big);
    expect(checkSeat(play(nine, RAISE), nine)).toBeUndefined();
    // Once a raised round is over no seat has a turn, so none can check.
    const table: Table = { players: 9, dealer: 6 }; // the player acts first
    const over = restFold(play(table, RAISE), table);
    expect(nextToAct(over, table)).toBeUndefined();
    expect(canCheck(over, table)).toBe(false);
  });

  it('checks for a big blind that owes nothing once the player has acted', () => {
    const table: Table = { players: 9, dealer: 6 }; // the player acts first
    const hand = restFold(play(table, CALL), table);
    expect(latestActions(hand).get(blindsOf(table).big)?.kind).toBe('call');
    expect(seatsIn(hand, table)).toEqual([0, blindsOf(table).big]);
    expect(nextToAct(hand, table)).toBeUndefined();
  });

  it('stops at the player when a raise gives them another turn', () => {
    const table: Table = { players: 9, dealer: 6 };
    const hand = restFold(play(table, CALL, RAISE), table);
    expect(nextToAct(hand, table)).toBe(0);
    expect(seatsIn(hand, table)).toEqual([0, 1]);
  });

  it('reads back a saved hand, and starts over when it breaks the order', () => {
    const hand = play(nine, CALL, RAISE);
    expect(handFrom(JSON.parse(JSON.stringify(hand)), nine)).toEqual(hand);
    const outOfTurn = { stages: { preflop: [{ seat: 5, kind: 'call' }] } };
    expect(handFrom(outOfTurn, nine)).toEqual(NEW_HAND);
    const badSize = { stages: { preflop: [{ seat: 3, kind: 'raise', size: 'huge' }] } };
    expect(handFrom(badSize, nine)).toEqual(NEW_HAND);
    expect(handFrom('junk', nine)).toEqual(NEW_HAND);
  });

  it('keeps each seat’s latest action', () => {
    const hand = play(nine, CALL, RAISE, ...Array<Move>(7).fill(FOLD), CALL);
    const latest = latestActions(hand);
    expect([latest.get(3)?.kind, latest.get(4)?.kind, latest.get(5)?.kind]).toEqual([
      'call',
      'raise',
      'fold',
    ]);
    expect(latestActions(NEW_HAND).size).toBe(0);
  });

  it('lets only the big blind check, and only while nobody has raised', () => {
    const limped = play(nine, ...Array<Move>(8).fill(CALL));
    expect(nextToAct(limped, nine)).toBe(2);
    expect(canCheck(limped, nine)).toBe(true);
    expect(canCheck(NEW_HAND, nine)).toBe(false);
    const raised = play(nine, RAISE, ...Array<Move>(7).fill(FOLD));
    expect(nextToAct(raised, nine)).toBe(2);
    expect(canCheck(raised, nine)).toBe(false);
  });
});
