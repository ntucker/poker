import { describe, expect, it } from '@jest/globals';

import { play } from '../../testing/play';
import { NEW_HAND, type Move } from '../hand';
import { normalize, paramsToFix, TABLE_PARAMS, tableView, withoutHandCard } from './tableParams';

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
    // A partial `hole` beside ranks comes only from a link: the ranks stand, the card is asked again.
    for (const hand of ['QJo', 'Q']) {
      expect(tableView({ hand, hole: '9h' }, unwalked, true).hole).toEqual([]);
    }
    // A `hand` with no ranks (only "o", or malformed) holds nothing to conflict with: the card stays.
    expect(tableView({ hand: 'o', hole: '9h' }, unwalked, true).hole).toHaveLength(1);
    // The slots show the exact cards from the first one picked.
    expect(tableView({ hole: '9h' }, unwalked, true).cards).toEqual([
      { rank: '9', suit: 'h' },
      undefined,
    ]);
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

  it('read a link from another device as a plain link until a seat is entered', () => {
    const copied = { hand: '98s', before: 'raise', walk: 'x:0.2' };
    expect(tableView(copied, unwalked, true).pick.ranks).toEqual(['9', '8']);
    expect(paramsToFix(copied, unwalked)).toEqual({ walk: 'h:4.2' });
    // From this device's earlier hand (New hand, a moved button), the cards go.
    expect(tableView({ ...copied, walk: 'h:3.2' }, unwalked, true).pick.ranks).toEqual([]);
    expect(tableView(copied, onFlop, true).pick.ranks).toEqual([]);
    // A link copied on a later street keeps what any plain link keeps.
    const river = { street: 'river', hole: 'AhQd', board: 'Kh7h2c4d9s', pot: '3', walk: 'x:0.9' };
    expect(tableView(river, unwalked, true)).toMatchObject({ street: 'river', turn: { pot: '3' } });
    expect(tableView(river, unwalked, true).board).toHaveLength(5);
    // A malformed walk (no hand id) names no hand at all: dropped, as before.
    expect(tableView({ ...copied, walk: '.2' }, unwalked, true).pick.ranks).toEqual([]);
  });

  it('are put right on the page: a stamp added, then whatever no longer belongs dropped', () => {
    expect(paramsToFix({ hand: '98s', before: 'raise' }, unwalked)).toEqual({ walk: 'h:4.2' });
    expect(paramsToFix({ hand: '98s', walk: 'h:4.2' }, onFlop)).toBeUndefined();
    // The first seat entered replaces the row's street and the one tap; the cards stay.
    expect(
      paramsToFix(
        { hand: '98s', street: 'river', before: 'raise', pot: '3', walk: 'h:4.1' },
        onFlop,
      ),
    ).toEqual({ street: undefined, before: undefined, pot: undefined, walk: 'h:4.2' });
    // A link from another hand loses everything it set.
    expect(paramsToFix({ hand: '98s', board: 'Kh7h2c', walk: 'x:0.2' }, onFlop)).toEqual({
      hand: undefined,
      board: undefined,
      walk: 'h:4.2',
    });
    // Undone back before the flop, the board goes.
    expect(
      paramsToFix({ board: 'Kh7h2c', walk: 'h:4.2' }, { ...table, hand: play(table, CALL) }),
    ).toEqual({
      board: undefined,
    });
  });

  it('are put right once: normalizing twice changes nothing', () => {
    const params = { hand: '98s', board: 'Kh7h2c4d', street: 'flop', pot: '3', walk: 'h:4.1' };
    for (const at of [unwalked, onFlop]) {
      const once = normalize(params, at);
      expect(normalize(once, at)).toEqual(once);
    }
  });

  it('leave the stacks alone: they are a read of the table, not of one hand', () => {
    expect(TABLE_PARAMS).not.toContain('stack');
    expect(TABLE_PARAMS).toEqual(expect.arrayContaining(['before', 'callers', 'size', 'raiser']));
  });

  it('drop more than two cards of the player’s, so they are asked again', () => {
    expect(normalize({ hole: '9h8h7h' }, unwalked).hole).toBeUndefined();
    expect(normalize({ hole: '9h8h' }, unwalked).hole).toBe('9h8h');
  });

  it('give back a card: its rank before the flop, both suits after it', () => {
    const exact = { hole: '9h8h', walk: 'h:4.2' };
    expect(withoutHandCard(tableView(exact, unwalked, true), 0).ranks).toEqual(['8']);
    // Picked low card first: slot 0 is the 8, though the pick lists the 9 first.
    const lowFirst = tableView({ ...exact, hole: '8h9h' }, unwalked, true);
    expect(withoutHandCard(lowFirst, 0).ranks).toEqual(['9']);
    expect(withoutHandCard(lowFirst, 1).ranks).toEqual(['8']);
    const flop = tableView({ ...exact, street: 'flop' }, unwalked, true);
    expect(withoutHandCard(flop, 0)).toEqual({ ranks: ['9', '8'], suited: true });
    expect(withoutHandCard(tableView({ hand: '98s' }, unwalked, true), 0).ranks).toEqual(['8']);
  });
});
