import { describe, expect, it } from '@jest/globals';

import { opponentPolicy } from './afterFlop';
import { cellOf, RESULTS } from './cells';
import { BET_SIZES, priceShare, streetSizes, valueTable, type Game } from './game';
import { playDeal, winnersSharing, type MultiwayDeal, type MultiwayGame } from './multiway';
import { multiwayResponse, withPlayer } from './multiwayResponse';
import { FIRST, policyIndex, policyOf, type Habits, type Policy, type SeatPolicy } from './policy';
import { RIVER, strengthOf, type Street } from './strength';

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

const habits = (table: Policy): SeatPolicy => ({ table, habits: true });

/** A game with `seats` in acting order and the player in seat `player`. */
const gameOf = (seats: readonly Policy[], player: number, depth = 10): MultiwayGame => ({
  seats: seats.map(habits),
  player,
  depth,
  sizes: BET_SIZES,
});

/** A deal where every seat has `strengths` on each street and the given river scores. */
function deal(scores: readonly number[], seed = 1, strengths = [4, 4, 2]): MultiwayDeal {
  return {
    strengths: Uint8Array.from(scores.flatMap(() => strengths)),
    scores: Int32Array.from(scores),
    seed,
  };
}

describe('playDeal', () => {
  it('plays deals worked by hand', () => {
    // 1. Seat 0 bets the flop and both others fold: it takes the pot of 1.
    const folds = gameOf([always(BETS), always(FOLDS), always(FOLDS)], 0);
    expect(playDeal(folds, deal([1, 2, 3]))).toBeCloseTo(1, 12);
    // The folders put in nothing.
    expect(playDeal({ ...folds, player: 1 }, deal([1, 2, 3]))).toBeCloseTo(0, 12);

    // 2. Seat 0 bets 2/3 on every street and two seats call: three bets of 2/3 triple the pot
    //    each street, to 27, of which each seat put in 2/3 × (1 + 3 + 9) = 26/3.
    const calledDown = gameOf([always(BETS), always({}), always({})], 0);
    expect(playDeal(calledDown, deal([3, 2, 1]))).toBeCloseTo(27 - 26 / 3, 12);
    expect(playDeal(calledDown, deal([1, 3, 2]))).toBeCloseTo(-26 / 3, 12);
    // A two-way split of the best hand halves the pot.
    expect(playDeal(calledDown, deal([3, 3, 1]))).toBeCloseTo(27 / 2 - 26 / 3, 12);
  });

  it('is the win share when everyone checks and calls', () => {
    const passive = gameOf([always({}), always({}), always({}), always({})], 2);
    expect(playDeal(passive, deal([5, 9, 9, 1]))).toBe(0.5);
    expect(playDeal(passive, deal([5, 9, 3, 1]))).toBeCloseTo(0, 12);
  });

  it('conserves chips: the seats take exactly the pot in every deal', () => {
    const level = (name: 'paysOff' | 'foldsALot' | 'default') => opponentPolicy(name);
    const tables = [level('paysOff'), level('foldsALot'), level('default'), level('paysOff')];
    for (const depth of [0.5, 3, 32]) {
      for (let seed = 0; seed < 200; seed++) {
        const dealt: MultiwayDeal = {
          strengths: Uint8Array.from({ length: 12 }, (_, i) =>
            i % 3 === 2 ? (seed + i) % 4 : (seed * 7 + i) % 8,
          ),
          scores: Int32Array.from([seed % 5, (seed * 3) % 5, (seed * 11) % 5, 2]),
          seed,
        };
        let total = 0;
        for (let player = 0; player < 4; player++)
          total += playDeal(gameOf(tables, player, depth), dealt);
        expect(total).toBeCloseTo(1, 9);
      }
    }
  });

  it('plays as the exact heads-up game with one opponent', () => {
    // The average over many deals of one cell approaches that cell's exact heads-up value.
    const player = opponentPolicy('paysOff');
    const opponent = opponentPolicy('default');
    const heads: Game = {
      player: habits(player),
      opponent: habits(opponent),
      playerFirst: false,
      depth: 4,
      sizes: BET_SIZES,
    };
    const exact = valueTable(heads);
    const mine = [3, 2, 1] as const;
    const theirs = [5, 4, 2] as const;
    const multi = gameOf([opponent, player], 1, 4);
    for (let result = 0; result < RESULTS; result++) {
      let total = 0;
      const trials = 40_000;
      for (let seed = 0; seed < trials; seed++) {
        total += playDeal(multi, {
          strengths: Uint8Array.from([...theirs, ...mine]),
          scores: Int32Array.from([1, result]),
          seed,
        });
      }
      expect(total / trials).toBeCloseTo(exact[cellOf(mine, theirs, result)]!, 1);
    }
  });

  it('folds habits less often to a bet the stack capped', () => {
    // With 1/3 behind, the bet of 2/3 is capped at 1/3: a price of 1/5 against 2/7 at full size,
    // so a seat that folds every full bet folds this one 7/10 of the time.
    const game = gameOf([always(BETS, 'flop'), always(FOLDS)], 0, 1 / 3);
    let total = 0;
    const trials = 20_000;
    for (let seed = 0; seed < trials; seed++) total += playDeal(game, deal([2, 1], seed));
    expect(total / trials).toBeCloseTo(0.7 * 1 + 0.3 * (5 / 3 - 1 / 3), 1);
  });

  it('lets a forced decision replace the policy, and reports every decision', () => {
    const game = gameOf([always({}), always(FOLDS)], 0);
    const seen: number[] = [];
    // The player's first decision is the flop's first action; forcing a bet wins the pot.
    expect(
      playDeal(game, deal([1, 2]), { at: 0, action: 1 }, (d) => seen.push(d.action)),
    ).toBeCloseTo(1, 12);
    expect(seen).toEqual([1]);
  });
});

describe('multiwayResponse', () => {
  it('bets every river hand when every opponent folds to a bet', () => {
    const game = withPlayer(gameOf([always({}), always(FOLDS), always(FOLDS)], 0, 8), always({}));
    const deals = Array.from({ length: 40 }, (_, seed) =>
      deal([seed % 3, (seed + 1) % 3, (seed + 2) % 3], seed, [4, 4, seed % 4]),
    );
    const trained = multiwayResponse(game, deals);
    expect(trained.converged).toBe(true);
    for (let cls = 0; cls < 4; cls++) {
      expect(trained.policy[policyIndex(RIVER, strengthOf(cls, false), FIRST) + 1]).toBe(1);
    }
  });
});

describe('shared betting rules', () => {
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
  });

  it('splits a showdown among the best live scores', () => {
    const scores = Int32Array.from([5, 9, 9, 3]);
    expect(winnersSharing(scores, 1)).toBe(2);
    expect(winnersSharing(scores, 0)).toBe(0);
    // With seat 2 folded, seat 1 wins alone.
    expect(winnersSharing(scores, 1, Uint8Array.from([0, 0, 1, 0]))).toBe(1);
  });
});
