import { describe, expect, it } from '@jest/globals';

import { NO_TRAITS } from '../opponents/traits';
import { NEW_HAND, type Move } from '../table/hand';
import type { Table } from '../table/table';
import { play } from '../testing/play';
import { riverState } from './river';

const FOLD: Move = { kind: 'fold' };
const CALL: Move = { kind: 'call' };
const cards = { hole: 'AhQd', board: 'Kh7h2c4d9s' };

describe('the river state', () => {
  it('knows the bettor when the walk leaves one other player', () => {
    const table: Table = { players: 9, dealer: 0 }; // seats 3 to 8 act first, then the player
    const hand = play(table, FOLD, FOLD, FOLD, FOLD, FOLD, FOLD, CALL, FOLD, CALL);
    const traits = { 2: { bluffsBig: 'often' as const } };
    const state = riverState(cards, { ...table, hand, traits });
    expect(state).toMatchObject({ twoLeft: 'known', others: [2], bettor: 2 });
    expect(state.input).toMatchObject({ bluffsBig: 'often' });
  });

  it('gives a three-way river no answer, and asks until the player says it is two', () => {
    const table = { players: 3 as const, dealer: 0, hand: NEW_HAND, traits: NO_TRAITS };
    expect(riverState(cards, table)).toMatchObject({ twoLeft: 'unasked', input: undefined });
    expect(riverState({ ...cards, twoLeft: 'no' }, table).input).toBeUndefined();
    const two = riverState({ ...cards, twoLeft: 'yes', bettor: '2', pot: '3' }, table);
    expect(two).toMatchObject({ bettor: 2, input: { multiple: 3 } });
  });

  it('waits for five board cards', () => {
    const table = { players: 2 as const, dealer: 0, hand: NEW_HAND, traits: NO_TRAITS };
    const state = riverState({ ...cards, board: 'Kh7h2c4d' }, table);
    expect(state).toMatchObject({ dealt: false, twoLeft: 'known', input: undefined });
  });
});
