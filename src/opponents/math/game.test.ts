import { describe, expect, it } from '@jest/globals';

import { opponentPolicy } from './afterFlop';
import { CELLS, cellOf, cellParts, RESULTS } from './cells';
import { BET_SIZES, priceShare, streetSizes, valueTable, type BetSizes, type Game } from './game';
import { policyOf, type Habits, type Policy } from './policy';
import type { Street } from './strength';

/** A policy that does the same on every street and with every strength. */
const always = (habits: Partial<Habits>, street?: Street) =>
  policyOf((_, __, s) => ({
    first: [1, 0],
    facingCheck: [1, 0],
    facingBet: [0, 1, 0],
    facingRaise: [0, 1],
    ...(street === undefined || s === street ? habits : {}),
  }));

const BETS: Partial<Habits> = { first: [0, 1], facingCheck: [0, 1] };
const FOLDS: Partial<Habits> = { facingBet: [1, 0, 0], facingRaise: [1, 0] };
const RAISES: Partial<Habits> = { facingBet: [0, 0, 1] };

/** Any one cell with showdown `result`; the always-policies above ignore strengths. */
const cell = (result: number) => cellOf([4, 4, 2], [6, 6, 3], result);

/** The player on `player` as a trained table, the opponent on `opponent` as habits. */
function game(
  player: Policy,
  opponent: Policy,
  playerFirst: boolean,
  depth = 10,
  sizes: BetSizes = BET_SIZES,
): Game {
  return {
    player: { table: player, habits: false },
    opponent: { table: opponent, habits: true },
    playerFirst,
    depth,
    sizes,
  };
}

/** Both seats on habit tables, so the two seats are alike but for their tables. */
const habitsGame = (...args: Parameters<typeof game>): Game => {
  const played = game(...args);
  return { ...played, player: { ...played.player, habits: true } };
};

describe('valueTable', () => {
  it('plays five deals worked by hand', () => {
    // 1. The player bets the flop and the opponent folds: the player takes the pot of 1.
    expect(valueTable(game(always(BETS), always(FOLDS), true))[cell(0)]).toBeCloseTo(1, 12);

    // 2. 2/3-pot bets called on every street grow the pot 7/3 times a street, to 343/27. The
    //    player put in half of what was added, (343/27 − 1) / 2 = 316/54.
    const calledDown = valueTable(game(always(BETS), always({}), true));
    expect(calledDown[cell(0)]).toBeCloseTo(-316 / 54, 12);
    expect(calledDown[cell(1)]).toBeCloseTo(0.5, 12);
    expect(calledDown[cell(2)]).toBeCloseTo(343 / 27 - 316 / 54, 12);

    // 3. With 2 pots behind, the flop bet of 2/3 leaves 4/3, so the turn bet of 14/9 is capped
    //    at 4/3, all-in: a pot of 5, of which the player put in 2. The river is not bet.
    const capped = valueTable(game(always(BETS), always({}), true, 2));
    expect(capped[cell(2)]).toBeCloseTo(5 - 2, 12);
    expect(capped[cell(0)]).toBeCloseTo(-2, 12);

    // 4. In position, the player raises the opponent's flop bet of 2/3 to 2 and is called; the
    //    pot of 5 is checked down.
    const raised = valueTable(game(always(RAISES, 'flop'), always(BETS, 'flop'), false));
    expect(raised[cell(2)]).toBeCloseTo(3, 12);
    expect(raised[cell(0)]).toBeCloseTo(-2, 12);

    // 5. The plan's examples, a flop pot of 10 blinds: put in 6 more and lose, −0.6 pots; put in
    //    3, called by 3, then win (16 − 3) ÷ 10 = +1.3, or split (8 − 3) ÷ 10 = +0.5.
    const fifth = { bet: 0.2, raiseTimes: 3 };
    const raisedAndLost = valueTable(
      game(always(RAISES, 'flop'), always(BETS, 'flop'), false, 10, fifth),
    );
    expect(raisedAndLost[cell(0)]).toBeCloseTo(-0.6, 12);
    const third = { bet: 0.3, raiseTimes: 3 };
    const betAndCalled = valueTable(game(always(BETS, 'flop'), always({}), true, 10, third));
    expect(betAndCalled[cell(2)]).toBeCloseTo(1.3, 12);
    expect(betAndCalled[cell(1)]).toBeCloseTo(0.5, 12);
  });

  it('conserves chips: the two players take exactly the pot in every cell', () => {
    const mirror = (c: number) => {
      const { player, opponent, result } = cellParts(c);
      return cellOf(opponent, player, RESULTS - 1 - result);
    };
    const one = opponentPolicy('paysOff');
    const other = opponentPolicy('foldsALot');
    for (const depth of [0, 0.5, 3, 32]) {
      for (const first of [true, false]) {
        const mine = valueTable(habitsGame(one, other, first, depth));
        const theirs = valueTable(habitsGame(other, one, !first, depth));
        for (let c = 0; c < CELLS; c += 7) expect(mine[c]! + theirs[mirror(c)]!).toBeCloseTo(1, 9);
      }
    }
  });

  it('is the win share when everyone checks and calls', () => {
    const values = valueTable(game(always({}), always({}), true, 8));
    for (let c = 0; c < CELLS; c += 11) expect(values[c]).toBe((c % RESULTS) / 2);
  });

  it('is the win share all-in, whatever the policies', () => {
    const values = valueTable(game(opponentPolicy('default'), always(BETS), false, 0));
    for (let c = 0; c < CELLS; c += 11) expect(values[c]).toBe((c % RESULTS) / 2);
  });
});

describe('habit tables', () => {
  it('fold less to a bet the stack capped than to a full one', () => {
    // With 1/3 behind, the player's bet of 2/3 is capped at 1/3. Calling it costs 1/3 of a pot
    // of 5/3, a price of 1/5 against 2/7 at full size, so an opponent who folds every full bet
    // folds this one only 7/10 of the time.
    const values = valueTable(game(always(BETS, 'flop'), always(FOLDS), true, 1 / 3));
    // Folds take the pot of 1; calls see a showdown of a pot of 5/3 with 1/3 put in.
    expect(values[cell(2)]).toBeCloseTo(0.7 * 1 + 0.3 * (5 / 3 - 1 / 3), 12);
  });
});

describe('street sizing', () => {
  it('caps the bet and raise at the stack and opens a raise only when it adds chips', () => {
    expect(streetSizes(3, 100, BET_SIZES)).toEqual({
      bet: 2,
      raise: 6,
      fullBet: 2,
      fullRaise: 6,
      canRaise: true,
    });
    expect(streetSizes(3, 2, BET_SIZES)).toMatchObject({ bet: 2, raise: 2, canRaise: false });
  });

  it('prices a capped call as a share of the full call, at most 1', () => {
    // A 1-chip all-in into 3 costs 1/5 of the pot after the call; the full bet's 2/7.
    expect(priceShare(1, 5, 2, 7)).toBeCloseTo(0.2 / (2 / 7));
    expect(priceShare(2, 7, 2, 7)).toBe(1);
    expect(priceShare(3, 5, 2, 7)).toBe(1);
  });
});
