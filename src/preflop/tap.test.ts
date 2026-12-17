import { describe, expect, it } from '@jest/globals';

import { handFromCode } from './rules';
import { canTap, chosenTap, tapInput, tapParams } from './tap';
import { NO_TRAITS, type JudgedTable } from '../opponents/traits';

const QJs = handFromCode('QJs');

describe('one-tap situations', () => {
  it('offer callers and raises only to a seat that acts after someone', () => {
    const firstToAct: JudgedTable = { players: 9, dealer: 6, traits: NO_TRAITS }; // the player acts first
    expect([canTap('unopened', firstToAct), canTap('callers', firstToAct)]).toEqual([true, false]);
    expect(chosenTap({ before: 'raise' }, firstToAct)).toBeUndefined();
    // No tap reads as "Nobody in", as the walk does before any seat is entered.
    expect(chosenTap({}, firstToAct)).toBe('unopened');
    expect(chosenTap({ before: 'junk' }, firstToAct)).toBe('unopened');
  });

  it('leave the big blind no "Nobody in"', () => {
    const bigBlind: JudgedTable = { players: 9, dealer: 7, traits: NO_TRAITS };
    expect([canTap('unopened', bigBlind), canTap('raise', bigBlind)]).toEqual([false, true]);
    expect(chosenTap({}, bigBlind)).toBeUndefined();
  });

  it('build the situation from the seat, and keep only counts the table can hold', () => {
    const button: JudgedTable = { players: 6, dealer: 0, traits: NO_TRAITS };
    expect(tapInput({ before: 'callers', callers: '9' }, QJs, button)).toEqual({
      hand: QJs,
      players: 6,
      situation: { kind: 'callers', heroIn: 'nothing', count: undefined },
      seatsBehind: 2,
      stack: undefined,
      raises: undefined,
    });
    expect(tapInput({ before: 'callers' }, undefined, button)).toBeUndefined();
    // The big blind at 6 players: 5 seats act first, one of them the raiser.
    const bigBlind: JudgedTable = { players: 6, dealer: 4, traits: NO_TRAITS };
    const raise = (callers: string) =>
      tapInput({ before: 'raise', callers }, QJs, bigBlind)!.situation;
    expect([raise('4'), raise('5')]).toMatchObject([{ callers: 4 }, { callers: undefined }]);
  });

  it('write back what a tap on a line set, and the seat that raised', () => {
    const button: JudgedTable = { players: 9, dealer: 0, traits: NO_TRAITS };
    const params = { before: 'raise', size: 'big', stack: 'short', raiser: '4' };
    expect(tapParams(tapInput(params, QJs, button)!)).toEqual({ ...params, callers: undefined });
  });

  it('read the raiser’s habit from their seat, once the player says which seat raised', () => {
    const button: JudgedTable = { players: 9, dealer: 0, traits: { 4: { raises: 'aLot' } } };
    const input = (raiser?: string) => tapInput({ before: 'raise', raiser }, QJs, button)!;
    expect(input().raises).toBeUndefined();
    expect(input('4')).toMatchObject({ situation: { raiser: 4 }, raises: 'aLot' });
    // Seats 1 and 2 are the blinds, behind the player on the button: neither raised before them.
    expect(input('1').situation).toHaveProperty('raiser', undefined);
  });
});
