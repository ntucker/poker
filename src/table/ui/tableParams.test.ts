import { describe, expect, it } from '@jest/globals';

import { play } from '../../testing/play';
import { NEW_HAND, type Move } from '../hand';
import { paramsToDrop, tableView } from './tableParams';

const CALL: Move = { kind: 'call' };
const table = { players: 2 as const, dealer: 0, handId: 'h:4', revision: 2 };
const unwalked = { ...table, hand: NEW_HAND };
const onFlop = { ...table, hand: play(table, CALL, CALL) };

describe('the table page’s params', () => {
  it('take the street from the walk once a seat is entered, and cut the board to it', () => {
    const view = tableView({ street: 'river', board: 'Kh7h2c4d9s', walk: 'h:4.2' }, onFlop, true);
    expect(view).toMatchObject({ street: 'flop', walked: true });
    expect(view.board).toHaveLength(3);
    expect(tableView({ street: 'turn', board: 'Kh7h2c4d9s' }, unwalked, true)).toMatchObject({
      street: 'turn',
      walked: false,
    });
  });

  it('make the exact cards the one source once both are picked', () => {
    expect(tableView({ hand: 'QJo', hole: '9h8h' }, unwalked, true).pick).toEqual({
      ranks: ['9', '8'],
      suited: true,
    });
    expect(tableView({ hand: 'QJo', hole: '9h' }, unwalked, true).pick.ranks).toEqual(['Q', 'J']);
  });

  it('drop the cards of another hand, and the turn of an earlier revision', () => {
    const params = { hand: '98s', board: 'Kh7h2c', pot: '4' };
    expect(tableView({ ...params, walk: 'h:3.2' }, onFlop, true)).toMatchObject({
      pick: { ranks: [] },
      board: [],
      turn: {},
    });
    const earlier = tableView({ ...params, walk: 'h:4.1' }, onFlop, true);
    expect(earlier.pick.ranks).toEqual(['9', '8']);
    expect(earlier.turn).toEqual({});
    expect(tableView({ ...params, walk: 'h:4.2' }, onFlop, true).turn).toMatchObject({ pot: '4' });
    // A walked hand takes nothing from a link with no walk.
    expect(tableView(params, onFlop, true).pick.ranks).toEqual([]);
    // Before the saved table is read nothing is dropped.
    expect(tableView(params, onFlop, false).pick.ranks).toEqual(['9', '8']);
  });

  it('are put right on the page: a stamp added, then whatever no longer belongs dropped', () => {
    expect(paramsToDrop({ hand: '98s' }, unwalked)).toEqual({ walk: 'h:4.2' });
    expect(paramsToDrop({ hand: '98s', walk: 'h:4.2' }, onFlop)).toBeUndefined();
    expect(paramsToDrop({ hand: '98s', pot: '3', walk: 'h:4.1' }, onFlop)).toMatchObject({
      pot: undefined,
      walk: 'h:4.2',
    });
    const fromElsewhere = paramsToDrop({ hand: '98s', walk: 'x:0.2' }, onFlop)!;
    expect(fromElsewhere).toMatchObject({ hand: undefined, walk: 'h:4.2' });
    expect('hand' in fromElsewhere).toBe(true);
  });
});
