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
 * turn's 46), and, when the screen has it, the pot as a multiple of the call.
 */
export interface DrawInput {
  readonly outs: number;
  readonly unseen: number;
  readonly multiple?: number;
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

/** The pot multiple a call on the next card needs, with `unseen` cards it may come from. */
export function neededOn(outs: number, unseen: number): number {
  return multipleNeeded(outs / unseen);
}

/**
 * The answer for a draw: call or fold at the price, and the pot multiple that would flip it.
 * With no street known, pass the flop's unseen cards: its multiple is the larger, so the answer
 * is safe on the turn too.
 */
export function decideDraw({
  outs,
  unseen = FLOP_UNSEEN,
  multiple,
}: {
  readonly outs: number;
  readonly unseen?: number;
  readonly multiple?: number;
}): Decision<DrawInput> {
  const pot = potMultiple(multiple);
  const decide = (input: DrawInput): Verdict => ({
    action: valueOf(pot, input) >= neededOn(input.outs, input.unseen) ? 'call' : 'fold',
  });
  return decisionOf(
    decide,
    { outs, unseen, multiple },
    [pot],
    [
      { id: 'flopNeeded', value: neededOn(outs, FLOP_UNSEEN) },
      { id: 'turnNeeded', value: neededOn(outs, TURN_UNSEEN) },
    ],
  );
}
