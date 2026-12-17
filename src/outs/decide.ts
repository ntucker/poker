import {
  decisionOf,
  valueOf,
  type Decision,
  type Factor,
  type Verdict,
} from '../decision/decision';
import { FLOP_UNSEEN, TURN_UNSEEN } from './draws';
import { multipleNeeded } from './price';

/**
 * A draw to price: its outs, the unseen cards the next card comes from (the flop's 47 or the
 * turn's 46), and, when the screen has them, the pot as a multiple of the call and how many of
 * the outs win.
 */
export interface DrawInput {
  readonly outs: number;
  readonly unseen: number;
  readonly multiple?: number;
  /** Fewer than `outs` when only the best of them are counted as winning. */
  readonly winning?: number;
}

/** What a screen knows about a draw; `decideDraw` fills in the rest. */
export interface DrawQuery {
  readonly outs: number;
  /** Unseen cards; leave out when the street is unknown (see `decideDraw`). */
  readonly unseen?: number;
  readonly multiple?: number;
  /**
   * When the outs make different hands, the count with only the best hands winning, then the
   * next best added, and so on, ending with `outs`: 9 then 12 for a flush and a pair of aces.
   */
  readonly winningSteps?: readonly number[];
}

/** 1 to 30 in steps of 0.1, built from integers so each value is the literal it reads as. */
const MULTIPLES = Array.from({ length: 291 }, (_, i) => (10 + i) / 10);

/**
 * The pot as a multiple of the call. Unset, it is the largest value, where any draw calls, so
 * the flip is the largest pot that folds. A price the player entered joins the values as it is,
 * so the verdict uses it exactly.
 */
function potMultiple(entered: number | undefined): Factor<DrawInput, number> {
  return {
    id: 'potMultiple',
    values:
      entered === undefined || MULTIPLES.includes(entered)
        ? MULTIPLES
        : [...MULTIPLES, entered].sort((a, b) => a - b),
    ordered: true,
    fallback: 30,
    get(input) {
      return input.multiple;
    },
    set(input, multiple) {
      return { ...input, multiple };
    },
  };
}

/**
 * How many of the outs win. The answer assumes all of them ("if these cards win"); the flip says
 * what to do when only the better hands among them would.
 */
function winningOuts(steps: readonly number[]): Factor<DrawInput, number> {
  return {
    id: 'winningOuts',
    values: steps,
    ordered: true,
    fallback: steps.at(-1)!,
    get(input) {
      return input.winning;
    },
    set(input, winning) {
      return { ...input, winning };
    },
  };
}

/** The pot multiple a call on the next card needs, with `unseen` cards it may come from. */
export function neededOn(outs: number, unseen: number): number {
  return multipleNeeded(outs / unseen);
}

/**
 * The answer for a draw: call or fold at the price, and what would flip it: the pot multiple,
 * and, given `winningSteps`, how many of the outs win. With no street known it prices the flop,
 * whose multiple is the larger, so the answer is safe on the turn too.
 */
export function decideDraw({
  outs,
  unseen = FLOP_UNSEEN,
  multiple,
  winningSteps = [],
}: DrawQuery): Decision<DrawInput> {
  const pot = potMultiple(multiple);
  const winning = winningOuts(winningSteps.length > 0 ? winningSteps : [outs]);
  const decide = (input: DrawInput): Verdict => ({
    action:
      valueOf(pot, input) >= neededOn(valueOf(winning, input), input.unseen) ? 'call' : 'fold',
  });
  return decisionOf(
    decide,
    { outs, unseen, multiple },
    winningSteps.length > 1 ? [pot, winning] : [pot],
    [
      { id: 'needed', value: neededOn(outs, unseen) },
      { id: 'flopNeeded', value: neededOn(outs, FLOP_UNSEEN) },
      { id: 'turnNeeded', value: neededOn(outs, TURN_UNSEEN) },
    ],
  );
}
