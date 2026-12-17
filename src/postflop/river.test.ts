import { describe, expect, it } from '@jest/globals';

import { NO_TRAITS } from '../opponents/traits';
import { NEW_HAND, type Move } from '../table/hand';
import type { Table } from '../table/table';
import { play } from '../testing/play';
import { riverState } from './river';

const FOLD: Move = { kind: 'fold' };
const CALL: Move = { kind: 'call' };
// Beats every bluff and no value bet: a call wins as often as the bettor bluffs.
const bluffCatcher = { vsValue: 0, vsBluffs: 1 };

describe('the river state', () => {
  it('knows the bettor when the walk leaves one other player', () => {
    const table: Table = { players: 9, dealer: 0 }; // seats 3 to 8 act first, then the player
    const hand = play(table, FOLD, FOLD, FOLD, FOLD, FOLD, FOLD, CALL, FOLD, CALL);
    const traits = { 2: { bluffsBig: 'often' as const } };
    const state = riverState({ pot: '3' }, bluffCatcher, {
      table: { ...table, hand, traits },
      ready: true,
    });
    expect(state).toMatchObject({ twoLeft: 'known', bettor: 2 });
    expect(state.answer?.input).toMatchObject({ bluffsBig: 'often', multiple: 3 });
    // The walk names the bettor, so the seat isn't asked.
    expect(state.answer?.whichSeat).toBeUndefined();
  });

  it('gives a three-way river no answer, and asks until the player says it is two', () => {
    const table = { players: 3 as const, dealer: 0, hand: NEW_HAND, traits: NO_TRAITS };
    expect(riverState({}, bluffCatcher, { table, ready: true })).toMatchObject({
      twoLeft: 'unasked',
      answer: undefined,
    });
    expect(
      riverState({ twoLeft: 'no' }, bluffCatcher, { table, ready: true }).answer,
    ).toBeUndefined();
    const two = riverState({ twoLeft: 'yes', bettor: '2', pot: '3' }, bluffCatcher, {
      table: table,
      ready: true,
    });
    expect(two).toMatchObject({ bettor: 2, answer: { input: { multiple: 3 } } });
  });

  it('asks which seat bet while the habit flips, and saves a flip there once the table is read', () => {
    const table = { players: 3 as const, dealer: 0, hand: NEW_HAND, traits: NO_TRAITS };
    const unknown = riverState({ twoLeft: 'yes', pot: '4' }, bluffCatcher, {
      table: table,
      ready: true,
    }).answer!;
    expect(unknown.whichSeat).toEqual([1, 2]);
    const habit = unknown.decision.factors[0]!;
    expect(unknown.canFlip(habit)).toBe(false);
    // Nor before the saved table is read, though the seat is named; the pot still can.
    const loading = riverState({ twoLeft: 'yes', bettor: '1', pot: '4' }, bluffCatcher, {
      table,
      ready: false,
    }).answer!;
    expect(loading.canFlip(loading.decision.factors[0]!)).toBe(false);
    expect(loading.canFlip(loading.decision.factors[1]!)).toBe(true);

    const known = riverState({ twoLeft: 'yes', bettor: '1', pot: '4' }, bluffCatcher, {
      table,
      ready: true,
    }).answer!;
    const flip = known.decision.factors[0]!.flips[0]!;
    expect(known.saveFor(flip.input)).toEqual({
      traits: { seat: 1, traits: { bluffsBig: 'sometimes' } },
    });
    const potFlip = known.decision.factors[1]!.flips[0]!;
    expect(known.saveFor(potFlip.input)).toEqual({ pot: String(potFlip.value) });
  });

  it('waits for the cards', () => {
    const table = { players: 2 as const, dealer: 0, hand: NEW_HAND, traits: NO_TRAITS };
    expect(riverState({}, undefined, { table, ready: true })).toMatchObject({
      twoLeft: 'known',
      answer: undefined,
    });
  });
});
