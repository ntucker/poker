import {
  decisionOf,
  valueOf,
  type Decision,
  type Factor,
  type Verdict,
} from '../decision/decision';
import { FLOP_UNSEEN, TURN_UNSEEN } from './draws';
import { multipleNeededOn } from './price';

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
  /** The pot multiples the screen offers, low to high; 1 to 30 in tenths when left out. */
  readonly potSteps?: readonly number[];
  /**
   * When the outs make different hands, the count with only the best hands winning, then the
   * next best added, and so on, ending with `outs`: 9 then 12 for a flush and a pair of aces.
   */
  readonly winningSteps?: readonly number[];
}

/** What can flip a draw's answer: the pot, and how many of the outs win, both numbers. */
export interface DrawFactors {
  readonly potMultiple: number;
  readonly winningOuts: number;
}
/** A draw priced without `winningSteps` lists only the pot. */
export type PotFactors = Pick<DrawFactors, 'potMultiple'>;
/**
 * The break-even pot multiples behind a draw's answer: `needed` for the next card from the
 * query's unseen count, `flopNeeded` and `turnNeeded` for each street whatever the query says.
 */
export type DrawFactId = 'needed' | 'flopNeeded' | 'turnNeeded';
export type DrawDecision = Decision<DrawInput, DrawFactors, DrawFactId>;
export type PotDecision = Decision<DrawInput, PotFactors, DrawFactId>;

/** 1 to 30 in steps of 0.1, built from integers so each value is the literal it reads as. */
const MULTIPLES = Array.from({ length: 291 }, (_, i) => (10 + i) / 10);

/**
 * The pot as a multiple of the call. Unset, it is the largest value, where any hand worth a call
 * calls, so the flip is the largest pot that folds. A price the player entered joins the values
 * as it is, so the verdict uses it exactly.
 */
export function potMultiple<Input extends { readonly multiple?: number }>(
  entered: number | undefined,
  steps: readonly number[],
): Factor<Input, number, 'potMultiple'> {
  return {
    id: 'potMultiple',
    values:
      entered === undefined || steps.includes(entered)
        ? steps
        : [...steps, entered].sort((a, b) => a - b),
    ordered: true,
    fallback: steps.at(-1)!,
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
function winningOuts(steps: readonly number[]): Factor<DrawInput, number, 'winningOuts'> {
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

/**
 * The answer for a draw: call or fold at the price, and what would flip it: the pot multiple,
 * and, given `winningSteps`, how many of the outs win. With no street known it prices the flop,
 * whose multiple is the larger, so the answer is safe on the turn too. Without `winningSteps`
 * it lists only the pot, so words for the pot alone fit its answer.
 */
export function decideDraw(query: DrawQuery & { readonly winningSteps?: undefined }): PotDecision;
export function decideDraw(query: DrawQuery): DrawDecision;
export function decideDraw({
  outs,
  unseen = FLOP_UNSEEN,
  multiple,
  potSteps = MULTIPLES,
  winningSteps = [],
}: DrawQuery): PotDecision | DrawDecision {
  const pot = potMultiple<DrawInput>(multiple, potSteps);
  const winning = winningOuts(winningSteps.length > 0 ? winningSteps : [outs]);
  const decide = (input: DrawInput): Verdict => ({
    action:
      valueOf(pot, input) >= multipleNeededOn(valueOf(winning, input), input.unseen)
        ? 'call'
        : 'fold',
  });
  return decisionOf<DrawInput, DrawFactors, DrawFactId>(
    decide,
    { outs, unseen, multiple },
    winningSteps.length > 1 ? [pot, winning] : [pot],
    {
      needed: multipleNeededOn(outs, unseen),
      flopNeeded: multipleNeededOn(outs, FLOP_UNSEEN),
      turnNeeded: multipleNeededOn(outs, TURN_UNSEEN),
    },
  );
}
