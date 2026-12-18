import {
  decisionOf,
  valueOf,
  type AnyFactorResult,
  type Decision,
  type Verdict,
} from '../decision/decision';
import { potMultiple } from '../outs/decide';
import { multipleNeeded } from '../outs/price';
import { BLUFFS_BIG, traitFactor, type BluffsBigLevel } from '../opponents/traits';
import { MAX_MULTIPLE, winChanceAgainst, type Showdown } from './range';

/**
 * A bet on the last card, heads-up: how the player's hand fares against the bettor's range, the
 * pot as a multiple of the call once the player enters it, and how often the bettor bluffs when
 * the player has judged them.
 */
export interface FacingBetInput {
  readonly showdown: Showdown;
  readonly multiple?: number;
  readonly bluffsBig?: BluffsBigLevel;
}

/** What can flip a river answer: how often the bettor bluffs, and the pot. */
export interface FacingBetFactors {
  readonly [BLUFFS_BIG.id]: BluffsBigLevel;
  readonly potMultiple: number;
}
/** The numbers behind the answer facing a bet: the chance to win, and the pot multiple needed. */
export type FacingBetFactId = 'winChance' | 'needed';
export type FacingBetDecision = Decision<FacingBetInput, FacingBetFactors, FacingBetFactId>;
export type FacingBetFactorResult = AnyFactorResult<FacingBetInput, FacingBetFactors>;

/**
 * The smallest pot, in calls, that pays a call against a bettor who bluffs at `level`; past
 * `MAX_MULTIPLE` no pot does.
 */
export function neededAgainst(showdown: Showdown, level: BluffsBigLevel): number {
  const needed = multipleNeeded(winChanceAgainst(showdown, level));
  return needed > MAX_MULTIPLE ? Infinity : needed;
}

const bluffsBig = traitFactor(
  BLUFFS_BIG,
  (input: FacingBetInput) => input.bluffsBig,
  (input: FacingBetInput, level: BluffsBigLevel) => ({ ...input, bluffsBig: level }),
);

/**
 * Call or fold facing a bet on the river, and what would flip it: how often the bettor bluffs,
 * which leads, then the pot. The verdict compares the price with the exact multiple needed.
 */
export function decideFacingBet(
  input: FacingBetInput,
  potSteps: readonly number[],
): FacingBetDecision {
  const pot = potMultiple<FacingBetInput>(input.multiple, potSteps);
  const decide = (at: FacingBetInput): Verdict => ({
    action:
      valueOf(pot, at) >= neededAgainst(at.showdown, valueOf(bluffsBig, at)) ? 'call' : 'fold',
  });
  const winChance = winChanceAgainst(input.showdown, valueOf(bluffsBig, input));
  return decisionOf(decide, input, [bluffsBig, pot], {
    winChance,
    // Uncapped, so the numbers behind a fold past the cap say how far past it is.
    needed: multipleNeeded(winChance),
  });
}
