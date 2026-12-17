import { describe, expect, it } from '@jest/globals';

import { bestResponse } from './bestResponse';
import { BET_SIZES, CELLS, cellParts, type Game } from './game';
import { policyIndex, policyOf, SITUATIONS, type Habits } from './policy';
import { CLASSES, strengthOf } from './strength';

const RIVER = 2;
const FIRST = SITUATIONS.indexOf('first');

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
  const expected = player[RIVER] < opponent[RIVER] ? 2 : player[RIVER] === opponent[RIVER] ? 1 : 0;
  return result === expected ? 1 : 0;
});

/** The player's chance of betting first to act on the river with river class `cls`. */
const riverBets = (trained: Float64Array, cls: number) =>
  trained[policyIndex(RIVER, strengthOf(cls, false), FIRST) + 1];

function train(opponent: Partial<Habits>) {
  const game: Game = {
    player: policy({}),
    opponent: policy(opponent),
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
