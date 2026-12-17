import { describe, expect, it, jest } from '@jest/globals';

import { loadSaved, save } from '../storage/device';
import { NEW_HAND } from '../table/hand';
import { setPlayers } from './Settings';
import {
  foldRest,
  getTableSession,
  moveDealer,
  newHand,
  recordAction,
  undoAction,
} from './TableSession';

jest.mock('expo-sqlite/localStorage/install', () => ({}));

describe('table session', () => {
  it('starts with the button on the player and no actions', async () => {
    save('table', undefined);
    expect(await getTableSession({ players: 6 })).toEqual({
      id: 'table',
      players: 6,
      dealer: 0,
      hand: NEW_HAND,
    });
  });

  it('enters, undoes and folds the rest of the actions', async () => {
    await getTableSession({ players: 3 });
    await moveDealer({ seat: 1 }); // seat 1 acts first, the player is the big blind
    await recordAction({ kind: 'raise', size: 'small' });
    await recordAction({ kind: 'call' });
    await undoAction();
    const folded = await foldRest();
    expect(folded.hand.stages.preflop).toEqual([
      { seat: 1, kind: 'raise', size: 'small' },
      { seat: 2, kind: 'fold' },
    ]);
    expect(loadSaved('table')).toEqual(folded);
  });

  it('ignores a move once the round is over', async () => {
    await getTableSession({ players: 2 });
    await recordAction({ kind: 'call' });
    const over = await recordAction({ kind: 'call' });
    expect(await recordAction({ kind: 'fold' })).toEqual(over);
  });

  it('clears the actions when the dealer button moves', async () => {
    await getTableSession({ players: 3 });
    await recordAction({ kind: 'call' });
    expect((await moveDealer({ seat: 2 })).hand).toEqual(NEW_HAND);
    await recordAction({ kind: 'call' });
    expect(await newHand()).toMatchObject({ dealer: 0, hand: NEW_HAND });
  });

  it('keeps the actions when the button is put on the seat that has it', async () => {
    await getTableSession({ players: 3 });
    const before = await recordAction({ kind: 'call' });
    expect(await moveDealer({ seat: before.dealer })).toEqual(before);
  });

  it('refuses a dealer seat the table does not have and keeps the hand', async () => {
    await getTableSession({ players: 3 });
    const before = await recordAction({ kind: 'call' });
    await expect(moveDealer({ seat: 3 })).rejects.toThrow(RangeError);
    expect(loadSaved('table')).toEqual(before);
  });

  it('starts over when the player count changes', async () => {
    save('table', {
      players: 9,
      dealer: 7,
      hand: { stages: { preflop: [{ seat: 1, kind: 'call' }] } },
    });
    expect(await getTableSession({ players: 9 })).toMatchObject({ dealer: 7 });
    expect(await getTableSession({ players: 4 })).toEqual({
      id: 'table',
      players: 4,
      dealer: 0,
      hand: NEW_HAND,
    });
    expect(loadSaved('table')).toMatchObject({ players: 4, dealer: 0 });
  });

  it('sets up the table when the player count is set', async () => {
    save('table', { players: 9, dealer: 5, hand: NEW_HAND });
    const { table } = await setPlayers({ players: 2 });
    expect(table).toEqual({ id: 'table', players: 2, dealer: 0, hand: NEW_HAND });
  });

  it('falls back to the defaults for values it does not recognise', async () => {
    save('table', { players: 9, dealer: 12, hand: { stages: { preflop: [{ seat: 'x' }] } } });
    expect(await getTableSession({ players: 9 })).toEqual({
      id: 'table',
      players: 9,
      dealer: 0,
      hand: NEW_HAND,
    });
  });
});
