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
  setTraits,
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
      traits: {},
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
      traits: {},
    });
    expect(loadSaved('table')).toMatchObject({ players: 4, dealer: 0 });
  });

  it('sets up the table when the player count is set', async () => {
    save('table', { players: 9, dealer: 5, hand: NEW_HAND });
    const { table } = await setPlayers({ players: 2 });
    expect(table).toEqual({ id: 'table', players: 2, dealer: 0, hand: NEW_HAND, traits: {} });
  });

  it('falls back to the defaults for values it does not recognise', async () => {
    save('table', { players: 9, dealer: 12, hand: { stages: { preflop: [{ seat: 'x' }] } } });
    expect(await getTableSession({ players: 9 })).toEqual({
      id: 'table',
      players: 9,
      dealer: 0,
      hand: NEW_HAND,
      traits: {},
    });
  });

  it('keeps how the player judges each seat from hand to hand, until it is cleared', async () => {
    save('table', undefined);
    await getTableSession({ players: 6 });
    await setTraits({ seat: 4, traits: { raises: 'aLot' } });
    await recordAction({ kind: 'call' });
    await moveDealer({ seat: 3 });
    expect((await newHand()).traits).toEqual({ 4: { raises: 'aLot' } });
    expect(loadSaved('table')).toMatchObject({ traits: { 4: { raises: 'aLot' } } });
    expect((await setTraits({ seat: 4, traits: { raises: undefined } })).traits).toEqual({});
  });

  it('refuses traits for the player’s own seat or a seat the table does not have', async () => {
    await getTableSession({ players: 3 });
    await expect(setTraits({ seat: 0, traits: { raises: 'aLot' } })).rejects.toThrow(RangeError);
    await expect(setTraits({ seat: 3, traits: { raises: 'aLot' } })).rejects.toThrow(RangeError);
  });

  it('keeps the traits of the seats a smaller table still has', async () => {
    save('table', {
      players: 9,
      dealer: 2,
      hand: NEW_HAND,
      traits: { 2: { raises: 'rarely' }, 7: { raises: 'aLot' } },
    });
    expect(await getTableSession({ players: 4 })).toMatchObject({
      dealer: 0,
      traits: { 2: { raises: 'rarely' } },
    });
    const { table } = await setPlayers({ players: 2 });
    expect(table.traits).toEqual({});
  });

  it('drops saved traits it does not recognise', async () => {
    save('table', {
      players: 6,
      dealer: 0,
      hand: NEW_HAND,
      traits: { 0: { raises: 'aLot' }, 3: { raises: 'never', bluffsBig: 'often' }, 4: 'x', x: {} },
    });
    expect((await getTableSession({ players: 6 })).traits).toEqual({ 3: { bluffsBig: 'often' } });
  });
});
