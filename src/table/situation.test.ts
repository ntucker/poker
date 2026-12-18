import { describe, expect, it } from '@jest/globals';

import { NEW_HAND, type Move } from './hand';
import { situationOf, withCallers } from './situation';
import type { Table } from './table';
import { play } from '../testing/play';

const FOLD: Move = { kind: 'fold' };
const CALL: Move = { kind: 'call' };
const RAISE: Move = { kind: 'raise', size: 'big' };

describe('the situation at the player’s turn', () => {
  it('is unopened when everyone before the player folds', () => {
    const table: Table = { players: 9, dealer: 0 };
    expect(situationOf(NEW_HAND, table)).toEqual({ kind: 'unopened', heroIn: 'nothing' });
  });

  it('answers before the player’s turn as if the seats still to act fold', () => {
    const table: Table = { players: 9, dealer: 0 }; // seats 3 to 8 act before the player
    expect(situationOf(play(table, CALL), table)).toEqual({
      kind: 'callers',
      heroIn: 'nothing',
      count: 1,
    });
  });

  it('knows the player in the small blind', () => {
    const table: Table = { players: 3, dealer: 2 }; // seat 0 small, seat 1 big
    expect(situationOf(play(table, CALL), table)).toEqual({
      kind: 'callers',
      heroIn: 'smallBlind',
      count: 1,
    });
  });

  it('knows the player in the big blind, facing a raise and a caller', () => {
    const table: Table = { players: 9, dealer: 7 }; // seat 8 small, seat 0 big
    const hand = play(table, FOLD, RAISE, CALL);
    expect(situationOf(hand, table)).toEqual({
      kind: 'raise',
      heroIn: 'bigBlind',
      size: 'big',
      callers: 1,
      raiser: 2,
    });
  });

  it('heads-up, the dealer is the small blind', () => {
    const table: Table = { players: 2, dealer: 0 };
    expect(situationOf(NEW_HAND, table)).toEqual({ kind: 'unopened', heroIn: 'smallBlind' });
  });

  it('is a re-raise when the player’s raise is raised again', () => {
    const table: Table = { players: 3, dealer: 0 }; // the player acts first
    const hand = play(table, RAISE, { kind: 'raise', size: 'allIn' });
    expect(situationOf(hand, table)).toEqual({
      kind: 'reraise',
      heroIn: 'raised',
      size: 'allIn',
      callers: 0,
      raiser: 1,
    });
  });

  it('knows the player called before a raise came back to them', () => {
    const table: Table = { players: 9, dealer: 6 }; // the player acts first
    const hand = play(table, CALL, RAISE);
    expect(situationOf(hand, table)).toEqual({
      kind: 'raise',
      heroIn: 'called',
      size: 'big',
      callers: 0,
      raiser: 1,
    });
  });

  it('is undefined when the player has no decision left', () => {
    const table: Table = { players: 9, dealer: 6 }; // the player acts first
    // Folded.
    expect(situationOf(play(table, FOLD), table)).toBeUndefined();
    // Acted, and no raise comes back to them.
    expect(situationOf(play(table, CALL), table)).toBeUndefined();
    // The big blind when everyone folds.
    const bigBlind: Table = { players: 9, dealer: 7 };
    expect(situationOf(play(bigBlind, ...Array<Move>(8).fill(FOLD)), bigBlind)).toBeUndefined();
  });

  it('reads only the round before the flop, and is undefined once the flop has begun', () => {
    const table: Table = { players: 2, dealer: 1 }; // the player is the big blind
    expect(situationOf(play(table, CALL), table)).toEqual({
      kind: 'callers',
      heroIn: 'bigBlind',
      count: 1,
    });
    // The player checks, and acts first on the flop: that turn is not a pre-flop situation.
    expect(situationOf(play(table, CALL, CALL), table)).toBeUndefined();
  });
});

describe('setting the callers of a situation', () => {
  it('sets limpers, or the callers of a raise, and leaves an unopened pot as it is', () => {
    expect(withCallers({ kind: 'callers', heroIn: 'nothing' }, 2)).toEqual({
      kind: 'callers',
      heroIn: 'nothing',
      count: 2,
    });
    expect(withCallers({ kind: 'raise', heroIn: 'bigBlind' }, 1)).toEqual({
      kind: 'raise',
      heroIn: 'bigBlind',
      callers: 1,
    });
    const unopened = { kind: 'unopened', heroIn: 'nothing' } as const;
    expect(withCallers(unopened, 3)).toBe(unopened);
  });
});
