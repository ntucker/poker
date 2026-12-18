import { describe, expect, it, jest } from '@jest/globals';

import { loadSaved, save } from '../storage/device';
import { NEW_HAND, type Move } from '../table/hand';
import { setPlayers } from './Settings';
import {
  foldRest,
  getTableSession,
  moveDealer,
  newHand,
  recordAction,
  setTraits,
  stampOf,
  undoAction,
  type HandStamp,
} from './TableSession';

jest.mock('expo-sqlite/localStorage/install', () => ({}));

/** The stamp of the saved hand: what the screen draws its buttons with. */
const savedStamp = () => stampOf(loadSaved('table') as HandStamp);

/** `move` tapped on the hand as it is saved now. */
const tap = (move: Move) => recordAction({ move, at: savedStamp() });

const CALL: Move = { kind: 'call' };
const ANY_ID = { handId: expect.any(String), revision: 0 };

describe('table session', () => {
  it('starts with the button on the player and no actions', async () => {
    save('table', undefined);
    expect(await getTableSession({ players: 6 })).toEqual({
      id: 'table',
      players: 6,
      dealer: 0,
      hand: NEW_HAND,
      ...ANY_ID,
      traits: {},
      version: 1,
    });
  });

  it('enters, undoes and folds the rest of the actions', async () => {
    await getTableSession({ players: 3 });
    await moveDealer({ seat: 1 }); // seat 1 acts first, the player is the big blind
    await tap({ kind: 'raise', size: 'small' });
    await tap({ kind: 'call' });
    await undoAction({ at: savedStamp() });
    const folded = await foldRest({ at: savedStamp() });
    expect(folded.hand.stages.preflop).toEqual([
      { seat: 1, kind: 'raise', size: 'small' },
      { seat: 2, kind: 'fold' },
    ]);
    expect(loadSaved('table')).toEqual(folded);
  });

  it('records the flop once the pre-flop round is over, and ignores moves once the walk is', async () => {
    save('table', undefined);
    await getTableSession({ players: 2 }); // the player is the dealer and small blind
    await tap(CALL);
    await tap(CALL); // the big blind checks
    const flop = await tap(CALL); // the big blind acts first after the flop
    expect(flop.hand.stages).toEqual({
      preflop: [
        { seat: 0, kind: 'call' },
        { seat: 1, kind: 'call' },
      ],
      flop: [{ seat: 1, kind: 'call' }],
    });
    await tap({ kind: 'raise', size: 'small' }); // the player bets...
    const won = await tap({ kind: 'fold' }); // ...and wins
    expect(await tap(CALL)).toEqual(won);
  });

  it('refuses the same closing move tapped twice: the flop waits for its first action', async () => {
    save('table', undefined);
    await getTableSession({ players: 2 });
    await tap(CALL);
    const drawn = savedStamp(); // the big blind's buttons
    await recordAction({ move: CALL, at: drawn });
    const again = await recordAction({ move: CALL, at: drawn });
    expect(again.hand.stages).toEqual({
      preflop: [
        { seat: 0, kind: 'call' },
        { seat: 1, kind: 'call' },
      ],
    });
    expect(loadSaved('table')).toEqual(again);
  });

  it('refuses a move drawn before an undo once a different move was entered', async () => {
    save('table', undefined);
    await getTableSession({ players: 6 });
    await tap({ kind: 'raise', size: 'small' }); // seat 3
    const drawn = savedStamp(); // seat 4's buttons
    await undoAction({ at: savedStamp() });
    await tap({ kind: 'raise', size: 'big' }); // seat 3 again, a different line
    const late = await recordAction({ move: CALL, at: drawn }); // the same count of actions
    expect(late.hand.stages.preflop).toEqual([{ seat: 3, kind: 'raise', size: 'big' }]);
  });

  it('refuses a move from the previous hand on a new one, and a Rest from it', async () => {
    save('table', undefined);
    const first = await getTableSession({ players: 6 });
    const next = await newHand({ at: savedStamp() });
    expect(next.handId).not.toBe(first.handId);
    expect(next.revision).toBe(0);
    // The new hand has no actions yet, so its revision matches the old one's: only the id differs.
    expect(await recordAction({ move: CALL, at: stampOf(first) })).toEqual(next);
    expect(await foldRest({ at: stampOf(first) })).toEqual(next);
  });

  it('refuses a second Undo or New hand tapped on the same buttons', async () => {
    save('table', undefined);
    await getTableSession({ players: 3 });
    await tap(CALL);
    await tap(CALL);
    const drawn = savedStamp();
    await undoAction({ at: drawn });
    expect((await undoAction({ at: drawn })).hand.stages.preflop).toHaveLength(1);
    const before = savedStamp();
    const next = await newHand({ at: before });
    expect(await newHand({ at: before })).toEqual(next); // the button moves one seat, not two
  });

  it('counts a revision for each change to the hand, and none for a refused or empty one', async () => {
    save('table', undefined);
    await getTableSession({ players: 3 });
    expect((await tap(CALL)).revision).toBe(1);
    expect((await undoAction({ at: savedStamp() })).revision).toBe(2);
    expect((await undoAction({ at: savedStamp() })).revision).toBe(2); // nothing to undo
  });

  it('gives a hand saved before hands had ids an id, and keeps its actions', async () => {
    const hand = { stages: { preflop: [{ seat: 3, kind: 'call' }] } };
    save('table', { players: 9, dealer: 0, hand });
    const session = await getTableSession({ players: 9 });
    expect(session).toMatchObject({ hand, ...ANY_ID });
    expect(loadSaved('table')).toMatchObject({ handId: session.handId });
  });

  it('loads a hand saved without a format that the rules now refuse as ended, until New hand', async () => {
    // Heads-up, the player all-in and seat 1 raising: the first walk allowed it.
    const hand = {
      stages: {
        preflop: [
          { seat: 0, kind: 'raise', size: 'allIn' },
          { seat: 1, kind: 'raise', size: 'small' },
        ],
      },
    };
    save('table', { players: 2, dealer: 0, hand, handId: 'abc:1', revision: 2 });
    const ended = await getTableSession({ players: 2 });
    expect(ended).toMatchObject({ hand: { ...hand, ended: true }, handId: 'abc:1', version: 1 });
    expect(await undoAction({ at: savedStamp() })).toEqual(ended);
    expect(await tap(CALL)).toEqual(ended);
    // Saved in today's format, it reads back ended, not reset.
    expect(await getTableSession({ players: 2 })).toEqual(ended);
    expect((await newHand({ at: savedStamp() })).hand).toEqual(NEW_HAND);
  });

  it('starts a new hand from a save in today’s format that the rules refuse', async () => {
    const hand = {
      stages: {
        preflop: [
          { seat: 0, kind: 'call', allIn: true },
          { seat: 1, kind: 'raise', size: 'small' },
        ],
      },
    };
    save('table', { players: 2, dealer: 0, hand, handId: 'abc:1', revision: 2, version: 1 });
    expect(await getTableSession({ players: 2 })).toMatchObject({
      hand: NEW_HAND,
      handId: 'abc:2',
    });
  });

  it('starts a new hand from a save in a format it has no reader for', async () => {
    const hand = { stages: { preflop: [{ seat: 0, kind: 'call' }] } };
    for (const version of [99, 'constructor']) {
      save('table', { players: 2, dealer: 0, hand, handId: 'abc:1', revision: 1, version });
      expect(await getTableSession({ players: 2 })).toMatchObject({
        hand: NEW_HAND,
        handId: 'abc:2',
      });
    }
  });

  it('reloads a hand saved mid-turn on the flop', async () => {
    const hand = {
      stages: {
        preflop: [
          { seat: 0, kind: 'call' },
          { seat: 1, kind: 'call' },
          { seat: 2, kind: 'call' },
        ],
        flop: [{ seat: 1, kind: 'raise', size: 'small' }],
      },
    };
    save('table', { players: 3, dealer: 0, hand, handId: 'abc:4', revision: 4 });
    expect(await getTableSession({ players: 3 })).toMatchObject({
      hand,
      handId: 'abc:4',
      revision: 4,
    });
  });

  it('clears the actions when the dealer button moves, and keeps the hand id', async () => {
    await getTableSession({ players: 3 });
    const before = await tap({ kind: 'call' });
    const moved = await moveDealer({ seat: 2 });
    expect(moved).toMatchObject({ hand: NEW_HAND, handId: before.handId });
    expect(moved.revision).toBeGreaterThan(before.revision);
    // A tap drawn before the move lands nowhere.
    expect(await recordAction({ move: CALL, at: stampOf(before) })).toEqual(moved);
    await tap({ kind: 'call' });
    expect(await newHand({ at: savedStamp() })).toMatchObject({ dealer: 0, hand: NEW_HAND });
  });

  it('keeps the actions when the button is put on the seat that has it', async () => {
    await getTableSession({ players: 3 });
    const before = await tap({ kind: 'call' });
    expect(await moveDealer({ seat: before.dealer })).toEqual(before);
  });

  it('refuses a dealer seat the table does not have and keeps the hand', async () => {
    await getTableSession({ players: 3 });
    const before = await tap({ kind: 'call' });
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
      ...ANY_ID,
      traits: {},
      version: 1,
    });
    expect(loadSaved('table')).toMatchObject({ players: 4, dealer: 0 });
  });

  it('sets up the table when the player count is set', async () => {
    save('table', { players: 9, dealer: 5, hand: NEW_HAND });
    const { table } = await setPlayers({ players: 2 });
    expect(table).toEqual({
      id: 'table',
      players: 2,
      dealer: 0,
      hand: NEW_HAND,
      ...ANY_ID,
      traits: {},
      version: 1,
    });
  });

  it('falls back to the defaults for values it does not recognise', async () => {
    save('table', { players: 9, dealer: 12, hand: { stages: { preflop: [{ seat: 'x' }] } } });
    expect(await getTableSession({ players: 9 })).toEqual({
      id: 'table',
      players: 9,
      dealer: 0,
      hand: NEW_HAND,
      ...ANY_ID,
      traits: {},
      version: 1,
    });
  });

  it('keeps how the player judges each seat from hand to hand, until it is cleared', async () => {
    save('table', undefined);
    await getTableSession({ players: 6 });
    await setTraits({ seat: 4, traits: { raises: 'aLot' } });
    await tap({ kind: 'call' });
    await moveDealer({ seat: 3 });
    expect((await newHand({ at: savedStamp() })).traits).toEqual({ 4: { raises: 'aLot' } });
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
