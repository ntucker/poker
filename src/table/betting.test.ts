import { describe, expect, it } from '@jest/globals';

import {
  afterAction,
  hasTurn,
  legalRaises,
  optionsOf,
  preflopRound,
  type BettingRound,
} from './betting';

/** Six seats in acting order: seats 0 to 3, then the small blind (4) and the big blind (5). */
function sixHanded(stacks: readonly number[] = [100, 100, 100, 100, 100, 100]): BettingRound {
  return preflopRound(stacks, { small: 4, big: 5 });
}

/** Applies each [seat, action] in turn. */
function play(round: BettingRound, ...steps: [number, Parameters<typeof afterAction>[2]][]) {
  return steps.reduce((r, [seat, action]) => afterAction(r, seat, action), round);
}

const fold = { kind: 'fold' } as const;
const check = { kind: 'check' } as const;
const call = { kind: 'call' } as const;
const raise = (to: number) => ({ kind: 'raise', to }) as const;

describe('betting', () => {
  it('posts the blinds and opens at twice the big blind', () => {
    const round = sixHanded();
    expect(round.seats[4]).toMatchObject({ put: 0.5, behind: 99.5 });
    expect(round.seats[5]).toMatchObject({ put: 1, behind: 99 });
    expect(optionsOf(round, 0)).toEqual({ call: 1, raise: { min: 2, allIn: 100 } });
  });

  it('makes a raise add at least the last full raise', () => {
    // An open to 4 is a full raise of 3, so the next raise reaches at least 7.
    const opened = play(sixHanded(), [0, raise(4)]);
    expect(opened).toMatchObject({ bet: 4, fullRaise: 3 });
    expect(optionsOf(opened, 1).raise?.min).toBe(7);
    expect(() => afterAction(opened, 1, raise(6))).toThrow(RangeError);
    // A re-raise to 10 is a full raise of 6.
    expect(play(opened, [1, raise(10)])).toMatchObject({ bet: 10, fullRaise: 6 });
  });

  it('always lets a seat go all-in for less', () => {
    // Facing an open to 4, a seat with 5 may go all-in to 5.
    const opened = play(sixHanded([100, 5, 100, 100, 100, 100]), [0, raise(4)]);
    expect(optionsOf(opened, 1)).toEqual({ call: 4, raise: { min: 5, allIn: 5 } });
    expect(legalRaises(opened, 1, [7, 10])).toEqual([5]);
    // It is not a full raise, so the minimum stays 3 above the bet.
    expect(play(opened, [1, raise(5)])).toMatchObject({ bet: 5, fullRaise: 3 });
  });

  it('reopens raising only when all-ins since add up to a full raise', () => {
    // The player (0) opens to 4, a seat all-in to 5, a deep seat calls 5: the player owes 1
    // and may only call or fold.
    const round = sixHanded([100, 5, 100, 7, 100, 100]);
    const once = play(round, [0, raise(4)], [1, raise(5)], [2, call]);
    expect(optionsOf(once, 0)).toEqual({ call: 1 });
    // A second all-in to 7 and the deep seat's call put the player 3 above its 4: it may raise.
    const twice = play(once, [3, raise(7)], [4, fold], [5, fold]);
    expect(optionsOf(twice, 2)).toEqual({ call: 2 }); // 2 above its 5: not reopened
    const called = play(twice, [2, call]);
    expect(optionsOf(called, 0)).toEqual({ call: 3, raise: { min: 10, allIn: 100 } });
  });

  it('lets nobody raise when no other seat still in has chips behind', () => {
    // Heads-up the dealer is the small blind; it goes all-in and the deep big blind may only call.
    const round = preflopRound([20, 100], { small: 0, big: 1 });
    const allIn = play(round, [0, raise(20)]);
    expect(optionsOf(allIn, 1)).toEqual({ call: 19 });
    expect(legalRaises(allIn, 1, [40, 60])).toEqual([]);
  });

  it('gives the big blind a free check when nobody raised', () => {
    const limped = play(sixHanded(), [0, call], [1, fold], [2, fold], [3, fold], [4, call]);
    expect(optionsOf(limped, 5)).toEqual({ call: 0, raise: { min: 2, allIn: 100 } });
    expect(() => afterAction(limped, 5, fold)).toThrow(RangeError);
    expect(play(limped, [5, check]).seats[5]).toMatchObject({ put: 1, actedAt: 1 });
  });

  it('drops sizes below the minimum raise but keeps all-in', () => {
    const opened = play(sixHanded([100, 100, 100, 100, 100, 30]), [0, raise(4)]);
    // The big blind's minimum is 7 and its all-in 30; sizes from all-in up become all-in.
    expect(legalRaises(opened, 5, [5, 7, 10, 20, 30, 40])).toEqual([7, 10, 20, 30]);
  });

  it('calls all-in for less with a stack short of the bet', () => {
    const opened = play(sixHanded([100, 3, 100, 100, 100, 100]), [0, raise(4)]);
    expect(optionsOf(opened, 1)).toEqual({ call: 3 });
    expect(play(opened, [1, call]).seats[1]).toMatchObject({ put: 3, behind: 0 });
  });

  it('gives a turn to each seat that owes chips or has not acted', () => {
    const opened = play(sixHanded(), [0, raise(4)]);
    expect([0, 1, 2, 3, 4, 5].map((seat) => hasTurn(opened, seat))).toEqual([
      false,
      true,
      true,
      true,
      true,
      true,
    ]);
    // Everyone calls: the round is over.
    const called = play(opened, [1, call], [2, call], [3, call], [4, call], [5, call]);
    expect([0, 1, 2, 3, 4, 5].some((seat) => hasTurn(called, seat))).toBe(false);
    // A seat facing a short all-in still has a turn, only to call or fold.
    const short = play(sixHanded([100, 5, 100, 100, 100, 100]), [0, raise(4)], [1, raise(5)]);
    expect(hasTurn(short, 0)).toBe(true);
    // When the others fold, the last seat in has no turn.
    const won = play(opened, [1, fold], [2, fold], [3, fold], [4, fold], [5, fold]);
    expect(hasTurn(won, 0)).toBe(false);
  });

  it('refuses an action the rules do not allow', () => {
    const opened = play(sixHanded(), [0, raise(4)]);
    expect(() => afterAction(opened, 1, check)).toThrow(RangeError);
    expect(() => afterAction(opened, 1, raise(200))).toThrow(RangeError);
    const folded = play(opened, [1, fold]);
    expect(() => optionsOf(folded, 1)).toThrow(RangeError);
    // The opener has acted and owes nothing: no turn to check again.
    expect(() => afterAction(opened, 0, check)).toThrow(RangeError);
  });

  it('lets a blind short of its blind post all it has', () => {
    const round = preflopRound([100, 0.4], { small: 0, big: 1 });
    expect(round.seats[1]).toMatchObject({ put: 0.4, behind: 0 });
    expect(round.bet).toBe(1);
  });
});
