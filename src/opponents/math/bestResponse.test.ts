import { describe, expect, it } from '@jest/globals';

import { bestOfStarts, bestResponse, playing, policyValue } from './bestResponse';
import { CELLS, cellParts } from './cells';
import { BET_SIZES, type Game } from './game';
import { FIRST, policyIndex, policyOf, type Habits } from './policy';
import { CLASSES, RIVER, strengthOf } from './strength';

const policy = (habits: Partial<Habits>) =>
  policyOf(() => ({
    first: [1, 0],
    facingCheck: [1, 0],
    facingBet: [0, 1, 0],
    facingRaise: [0, 1],
    ...habits,
  }));

/** Every cell whose river showdown goes to the better river class, ties splitting. */
const WEIGHTS = Float64Array.from({ length: CELLS }, (_, cell) => {
  const { player, opponent, result } = cellParts(cell);
  const [mine, theirs] = [player[RIVER]!, opponent[RIVER]!];
  const expected = mine < theirs ? 2 : mine === theirs ? 1 : 0;
  return result === expected ? 1 : 0;
});

/** The player's chance of betting first to act on the river with river class `cls`. */
const riverBets = (trained: Float64Array, cls: number) =>
  trained[policyIndex(RIVER, strengthOf(cls, false), FIRST) + 1];

function train(opponent: Partial<Habits>) {
  const game: Game = {
    player: { table: policy({}), habits: false },
    opponent: { table: policy(opponent), habits: true },
    playerFirst: true,
    depth: 8,
    sizes: BET_SIZES,
  };
  return bestResponse(game, WEIGHTS);
}

describe('bestResponse', () => {
  it('bets every river hand into an opponent who folds to every bet', () => {
    const trained = train({ facingBet: [1, 0, 0] });
    expect(trained.converged).toBe(true);
    for (let cls = 0; cls < CLASSES; cls++) expect(riverBets(trained.policy, cls)).toBe(1);
  });

  it('bets only strong river hands into an opponent who calls every bet', () => {
    const trained = train({});
    expect(trained.converged).toBe(true);
    expect(riverBets(trained.policy, 0)).toBe(1);
    expect(riverBets(trained.policy, CLASSES - 1)).toBe(0);
  });
});

describe('bestOfStarts', () => {
  it('keeps the start whose trained policy is worth most on the training deals', () => {
    const game: Game = {
      player: { table: policy({}), habits: false },
      opponent: { table: policy({ facingBet: [0.5, 0.5, 0] }), habits: true },
      playerFirst: true,
      depth: 8,
      sizes: BET_SIZES,
    };
    const starts = {
      checks: policy({}),
      bets: policy({ first: [0, 1], facingCheck: [0, 1] }),
    };
    const best = bestOfStarts(game, WEIGHTS, starts);
    for (const [name, start] of Object.entries(starts)) {
      const trained = bestResponse(playing(game, start), WEIGHTS);
      const value = policyValue(playing(game, trained.policy), WEIGHTS);
      expect(best.values[name]).toBe(value);
      expect(best.values[best.start]).toBeGreaterThanOrEqual(value);
    }
  });
});
